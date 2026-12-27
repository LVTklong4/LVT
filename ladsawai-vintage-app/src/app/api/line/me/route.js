import { NextResponse } from 'next/server';
import { getSupabaseAdmin } from '@/lib/supabaseAdmin';
import {
  authenticateLiffRequest,
  isLineSelfServiceEnabled,
  isLineTestMode,
  isLineTestUser
} from '@/services/line/lineAuthService';
import { fetchUnifiedCustomerPortfolio } from '@/services/line/lineCustomerDataService';

export async function POST(req) {
  try {
    const body = await req.json().catch(() => ({}));
    const auth = await authenticateLiffRequest(req, body);
    if (!auth.ok) {
      return NextResponse.json({ success: false, error: auth.error }, { status: auth.status });
    }

    const supabaseAdmin = getSupabaseAdmin();
    if (!supabaseAdmin) {
      return NextResponse.json({
        success: false,
        error: 'ระบบกำลังปรับปรุงการเชื่อมต่อ กรุณาลองใหม่ภายหลัง'
      }, { status: 503 });
    }

    const { lineUserId, displayName, pictureUrl } = auth;
    const featureEnabled = isLineSelfServiceEnabled(lineUserId);
    const isTestUser = isLineTestUser(lineUserId);

    const { data: lineUser, error: userErr } = await supabaseAdmin
      .from('line_users')
      .select('line_user_id, phone, display_name, picture_url, registered_at, updated_at')
      .eq('line_user_id', lineUserId)
      .maybeSingle();

    if (userErr) throw userErr;

    if (!lineUser || !lineUser.phone) {
      return NextResponse.json({
        success: true,
        registered: false,
        featureEnabled,
        isTestUser,
        testMode: isLineTestMode(),
        profile: { lineUserId, displayName, pictureUrl },
        portfolio: null
      });
    }

    const portfolio = featureEnabled
      ? await fetchUnifiedCustomerPortfolio(supabaseAdmin, lineUser.phone)
      : null;

    return NextResponse.json({
      success: true,
      registered: true,
      featureEnabled,
      isTestUser,
      testMode: isLineTestMode(),
      profile: {
        lineUserId,
        displayName: lineUser.display_name || displayName,
        pictureUrl: lineUser.picture_url || pictureUrl,
        phone: lineUser.phone
      },
      portfolio
    });
  } catch (err) {
    console.error('[LINE Me API Error]', err);
    return NextResponse.json({
      success: false,
      error: err.message || 'ไม่สามารถโหลดข้อมูลบัญชี LINE ได้'
    }, { status: 500 });
  }
}
