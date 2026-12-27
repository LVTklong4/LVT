/**
 * LINE LIFF Authentication & Test-Mode Isolation Helper
 * - Verifies LIFF ID Tokens server-side via LINE OAuth2 Verify API
 * - Enforces LINE_TEST_MODE + LINE_TEST_USER_IDS so new features only show
 *   on approved personal test accounts until switched to public launch.
 */

export function getLineLiffId() {
  return (process.env.NEXT_PUBLIC_LINE_LIFF_ID || '2008895416-VNkDCPju').trim();
}

export function getLineLoginChannelId() {
  const explicit = (process.env.LINE_LOGIN_CHANNEL_ID || '').trim();
  if (explicit) return explicit;
  const liffId = getLineLiffId();
  return liffId.includes('-') ? liffId.split('-')[0] : '';
}

export function isLineTestMode() {
  return String(process.env.LINE_TEST_MODE || '').trim().toLowerCase() === 'true';
}

export function getLineTestUserIds() {
  return String(process.env.LINE_TEST_USER_IDS || '')
    .split(',')
    .map(s => s.trim())
    .filter(Boolean);
}

export function isLineTestUser(lineUserId) {
  if (!lineUserId) return false;
  return getLineTestUserIds().includes(String(lineUserId).trim());
}

/**
 * Returns true if Phase 2/3 LINE self-service features should be active for this user.
 * When LINE_TEST_MODE=true, ONLY users listed in LINE_TEST_USER_IDS receive the new experience.
 */
export function isLineSelfServiceEnabled(lineUserId) {
  if (!isLineTestMode()) return true;
  return isLineTestUser(lineUserId);
}

/**
 * Verifies a LINE LIFF ID Token against LINE's official OAuth2 verify endpoint.
 * Prevents clients from spoofing another customer's lineUserId.
 */
export async function verifyLiffIdToken(idToken) {
  if (!idToken || typeof idToken !== 'string') {
    return { valid: false, error: 'Missing LIFF ID Token' };
  }

  const clientId = getLineLoginChannelId();
  if (!clientId) {
    return { valid: false, error: 'LINE_LOGIN_CHANNEL_ID is not configured' };
  }

  try {
    const params = new URLSearchParams();
    params.set('id_token', idToken.trim());
    params.set('client_id', clientId);

    const res = await fetch('https://api.line.me/oauth2/v2.1/verify', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: params.toString()
    });

    const data = await res.json().catch(() => ({}));
    if (!res.ok || !data.sub) {
      return {
        valid: false,
        error: data.error_description || data.error || `LINE token verify failed (${res.status})`
      };
    }

    return {
      valid: true,
      lineUserId: data.sub,
      displayName: data.name || '',
      pictureUrl: data.picture || ''
    };
  } catch (err) {
    return { valid: false, error: err.message || 'LINE verify network error' };
  }
}

/**
 * Extracts and verifies LIFF ID Token from Authorization Bearer header or JSON body.
 */
export async function authenticateLiffRequest(req, body = {}) {
  const authHeader = req.headers.get('authorization') || '';
  const bearerToken = authHeader.toLowerCase().startsWith('bearer ')
    ? authHeader.slice(7).trim()
    : '';
  const idToken = bearerToken || body?.idToken || '';

  if (!idToken) {
    return { ok: false, status: 401, error: 'กรุณาเข้าใช้งานผ่านแอป LINE เพื่อยืนยันตัวตน' };
  }

  const verified = await verifyLiffIdToken(idToken);
  if (!verified.valid) {
    return { ok: false, status: 401, error: `ยืนยันตัวตน LINE ไม่สำเร็จ: ${verified.error}` };
  }

  return {
    ok: true,
    lineUserId: verified.lineUserId,
    displayName: verified.displayName || body?.displayName || '',
    pictureUrl: verified.pictureUrl || body?.pictureUrl || ''
  };
}
