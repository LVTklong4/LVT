import { NextResponse } from 'next/server';
import crypto from 'crypto';
import { getSupabaseAdmin } from '@/lib/supabaseAdmin';
import { requireStaffApiAuth } from '@/lib/serverAuth';
import { normalizeThaiPhoneNumber } from '@/services/line/lineService';
import { getLineLiffId } from '@/services/line/lineAuthService';
import { findCustomerAcrossModules } from '@/services/line/lineCustomerDataService';
import {
  unlinkVendorRichMenuFromUser,
  syncMemberRichMenuByPhone
} from '@/services/line/lineRichMenuService';

const INVITE_TTL_MINUTES = 30;

export async function GET(req) {
  const auth = await requireStaffApiAuth(req);
  if (auth.error) return auth.error;

  const supabaseAdmin = getSupabaseAdmin();
  if (!supabaseAdmin) {
    return NextResponse.json({ success: false, error: 'Database admin client unavailable' }, { status: 503 });
  }

  try {
    const { searchParams } = new URL(req.url);
    const cleanPhone = normalizeThaiPhoneNumber(searchParams.get('phone') || '');
    if (!cleanPhone || cleanPhone.length < 9) {
      return NextResponse.json({ success: false, error: 'เบอร์โทรศัพท์ไม่ถูกต้อง' }, { status: 400 });
    }

    const [boundRes, activeInviteRes] = await Promise.all([
      supabaseAdmin
        .from('line_users')
        .select('line_user_id, display_name, picture_url, phone, pdpa_accepted_at, pdpa_version, rich_menu_tier, updated_at')
        .eq('phone', cleanPhone)
        .order('updated_at', { ascending: false })
        .limit(3),
      supabaseAdmin
        .from('line_invite_tokens')
        .select('id, token, expires_at, created_at, created_by, status')
        .eq('phone', cleanPhone)
        .eq('status', 'active')
        .gt('expires_at', new Date().toISOString())
        .order('created_at', { ascending: false })
        .limit(1)
    ]);

    const bound = boundRes.data?.[0] || null;
    const activeInvite = activeInviteRes.data?.[0] || null;
    const liffUrl = `https://liff.line.me/${getLineLiffId()}`;

    return NextResponse.json({
      success: true,
      phone: cleanPhone,
      binding: bound
        ? {
            isBound: true,
            displayName: bound.display_name || 'ผู้ใช้ LINE',
            pictureUrl: bound.picture_url || '',
            pdpaAcceptedAt: bound.pdpa_accepted_at || null,
            pdpaVersion: bound.pdpa_version || null,
            richMenuTier: bound.rich_menu_tier || 'vendor',
            updatedAt: bound.updated_at || null
          }
        : { isBound: false },
      activeInvite: activeInvite
        ? {
            inviteUrl: `${liffUrl}?invite=${activeInvite.token}`,
            expiresAt: activeInvite.expires_at,
            createdBy: activeInvite.created_by
          }
        : null
    });
  } catch (err) {
    console.error('[LINE Invite GET Error]', err);
    return NextResponse.json({ success: false, error: err.message || 'ตรวจสอบสถานะ LINE ไม่สำเร็จ' }, { status: 500 });
  }
}

export async function POST(req) {
  const auth = await requireStaffApiAuth(req);
  if (auth.error) return auth.error;

  const supabaseAdmin = getSupabaseAdmin();
  if (!supabaseAdmin) {
    return NextResponse.json({ success: false, error: 'Database admin client unavailable' }, { status: 503 });
  }

  try {
    const body = await req.json().catch(() => ({}));
    const action = body.action || 'create_invite';
    const cleanPhone = normalizeThaiPhoneNumber(body.phone || '');

    if (!cleanPhone || cleanPhone.length < 9) {
      return NextResponse.json({ success: false, error: 'กรุณาระบุเบอร์โทรศัพท์มือถือ 10 หลักของผู้ค้าให้ครบถ้วนก่อนสร้างลิงก์' }, { status: 400 });
    }

    // Action A: Safe Rich Menu lifecycle check (called after marking non-renewal / move-out)
    if (action === 'sync_rich_menu') {
      const syncRes = await syncMemberRichMenuByPhone(supabaseAdmin, cleanPhone);
      return NextResponse.json({ success: true, ...syncRes });
    }

    // Action B: Create fresh 30-minute one-time member invite link
    const lookup = await findCustomerAcrossModules(supabaseAdmin, cleanPhone);
    if (!lookup.found) {
      return NextResponse.json({
        success: false,
        error: 'ไม่พบข้อมูลสัญญารายเดือน ห้องเช่า หรือฝากของสำหรับเบอร์โทรนี้ กรุณาบันทึกข้อมูลสัญญาให้เรียบร้อยก่อนสร้างลิงก์'
      }, { status: 404 });
    }

    const officerName = auth.admin?.name || auth.user?.email || 'Staff';
    const customerName = String(body.customerName || lookup.customerName || 'ผู้ค้า').trim();
    const targetType = ['monthly', 'room', 'storage'].includes(body.targetType) ? body.targetType : 'monthly';
    const sourceContractId = body.contractId ? String(body.contractId) : null;

    // Revoke any previous unused active links for this phone so only the latest link is valid
    await supabaseAdmin
      .from('line_invite_tokens')
      .update({ status: 'revoked' })
      .eq('phone', cleanPhone)
      .eq('status', 'active');

    const token = crypto.randomBytes(18).toString('base64url');
    const expiresAt = new Date(Date.now() + INVITE_TTL_MINUTES * 60 * 1000).toISOString();

    const { error: insErr } = await supabaseAdmin
      .from('line_invite_tokens')
      .insert([{
        token,
        phone: cleanPhone,
        customer_name: customerName,
        source_contract_id: sourceContractId,
        target_type: targetType,
        created_by: officerName,
        expires_at: expiresAt,
        status: 'active'
      }]);

    if (insErr) throw insErr;

    const liffUrl = `https://liff.line.me/${getLineLiffId()}`;
    const inviteUrl = `${liffUrl}?invite=${token}`;

    const copyText = [
      `ตลาดนัดลาดสวายวินเทจ`,
      `เรียนคุณ ${customerName}`,
      `กรุณากดลิงก์ด้านล่างจากแอป LINE ของเจ้าของล็อค เพื่อตรวจสอบข้อมูลสัญญาและเปิดใช้งานเมนูสมาชิก (เช็คยอด / แจ้งลาหยุด / ส่งสลิป):`,
      inviteUrl,
      `*ลิงก์นี้ใช้งานได้ครั้งเดียวภายใน ${INVITE_TTL_MINUTES} นาที*`
    ].join('\n');

    await supabaseAdmin.from('activity_logs').insert([{
      id: `ACT-LINE-INVITE-${Date.now()}`,
      timestamp: new Date().toISOString(),
      officer_name: officerName,
      officer_role: auth.admin?.role || 'Staff',
      action_type: 'LINE_INVITE_CREATED',
      details: `สร้างลิงก์ผูกบัญชี LINE (${INVITE_TTL_MINUTES} นาที ใช้ครั้งเดียว) ให้คุณ ${customerName} (${cleanPhone})`
    }]);

    return NextResponse.json({
      success: true,
      inviteUrl,
      copyText,
      expiresAt,
      expiresInMinutes: INVITE_TTL_MINUTES,
      customerName,
      phone: cleanPhone,
      categories: lookup.categories
    });
  } catch (err) {
    console.error('[LINE Invite POST Error]', err);
    return NextResponse.json({ success: false, error: err.message || 'สร้างลิงก์ผูกบัญชี LINE ไม่สำเร็จ' }, { status: 500 });
  }
}

export async function DELETE(req) {
  const auth = await requireStaffApiAuth(req);
  if (auth.error) return auth.error;

  const supabaseAdmin = getSupabaseAdmin();
  if (!supabaseAdmin) {
    return NextResponse.json({ success: false, error: 'Database admin client unavailable' }, { status: 503 });
  }

  try {
    const { searchParams } = new URL(req.url);
    const cleanPhone = normalizeThaiPhoneNumber(searchParams.get('phone') || '');
    const reason = String(searchParams.get('reason') || 'เปลี่ยนเครื่อง/เปลี่ยนบัญชี LINE').trim();

    if (!cleanPhone || cleanPhone.length < 9) {
      return NextResponse.json({ success: false, error: 'กรุณาระบุเบอร์โทรศัพท์ที่ต้องการปลดผูก LINE' }, { status: 400 });
    }

    const { data: boundRows, error: findErr } = await supabaseAdmin
      .from('line_users')
      .select('line_user_id, display_name, phone')
      .eq('phone', cleanPhone);

    if (findErr) throw findErr;

    // 1. Revert per-user Rich Menu back to default general menu (FREE 0 push quota)
    for (const row of (boundRows || [])) {
      await unlinkVendorRichMenuFromUser(row.line_user_id);
    }

    // 2. Remove line_users binding & revoke any active invite links for this phone
    if (boundRows && boundRows.length > 0) {
      const { error: delErr } = await supabaseAdmin
        .from('line_users')
        .delete()
        .eq('phone', cleanPhone);
      if (delErr) throw delErr;
    }

    await supabaseAdmin
      .from('line_invite_tokens')
      .update({ status: 'revoked' })
      .eq('phone', cleanPhone)
      .eq('status', 'active');

    const officerName = auth.admin?.name || auth.user?.email || 'Staff';
    const names = (boundRows || []).map(r => r.display_name || r.line_user_id).join(', ') || '-';

    await supabaseAdmin.from('activity_logs').insert([{
      id: `ACT-LINE-UNLINK-${Date.now()}`,
      timestamp: new Date().toISOString(),
      officer_name: officerName,
      officer_role: auth.admin?.role || 'Staff',
      action_type: 'LINE_ACCOUNT_UNLINKED',
      details: `ปลดผูกบัญชี LINE เบอร์ ${cleanPhone} (บัญชีเดิม: ${names}) เหตุผล: ${reason}`
    }]);

    return NextResponse.json({
      success: true,
      unlinkedCount: (boundRows || []).length,
      message: 'ปลดผูกบัญชี LINE และปรับเมนูกลับเป็นลูกค้าทั่วไปเรียบร้อยแล้ว สามารถออกลิงก์ผูกบัญชีใหม่ได้ทันที'
    });
  } catch (err) {
    console.error('[LINE Invite DELETE Error]', err);
    return NextResponse.json({ success: false, error: err.message || 'ปลดผูกบัญชี LINE ไม่สำเร็จ' }, { status: 500 });
  }
}
