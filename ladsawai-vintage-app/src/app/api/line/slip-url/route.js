import { NextResponse } from 'next/server';
import { getSupabaseAdmin } from '@/lib/supabaseAdmin';
import { requireStaffApiAuth } from '@/lib/serverAuth';

/**
 * Generates a short-lived signed URL for private payment slips stored in Supabase Storage
 * (e.g., LINE-submitted slips approved into `transactions.slip_url` as `line/...`).
 * Strictly gated behind authenticated Staff/Admin JWT.
 */
export async function GET(req) {
  const auth = await requireStaffApiAuth(req);
  if (auth.error) return auth.error;

  const supabaseAdmin = getSupabaseAdmin();
  if (!supabaseAdmin) {
    return NextResponse.json({ success: false, error: 'Database admin client unavailable' }, { status: 503 });
  }

  try {
    const { searchParams } = new URL(req.url);
    const rawPath = String(searchParams.get('path') || '').trim();

    if (!rawPath || !rawPath.startsWith('line/') || rawPath.includes('..') || rawPath.includes('\\')) {
      return NextResponse.json({ success: false, error: 'เส้นทางไฟล์สลิปไม่ถูกต้อง' }, { status: 400 });
    }

    const { data, error } = await supabaseAdmin.storage
      .from('payment-slips')
      .createSignedUrl(rawPath, 900);

    if (error || !data?.signedUrl) {
      return NextResponse.json(
        { success: false, error: 'ไม่พบไฟล์รูปภาพสลิปในระบบ (อาจถูกลบหรือหมดอายุแล้ว)' },
        { status: 404 }
      );
    }

    return NextResponse.json({ success: true, signedUrl: data.signedUrl });
  } catch (err) {
    console.error('[LINE Slip URL GET Error]', err);
    return NextResponse.json({ success: false, error: err.message || 'ไม่สามารถโหลดรูปภาพสลิปได้' }, { status: 500 });
  }
}
