import { NextResponse } from 'next/server';
import { getSupabaseAdmin } from '@/lib/supabaseAdmin';
import { supabase } from '@/lib/supabase';
import { requireStaffApiAuth } from '@/lib/serverAuth';

export async function GET(req) {
  try {
    const { searchParams } = new URL(req.url);
    const date = searchParams.get('date');
    const prevToDate = searchParams.get('prevToDate');
    const statusOnly = searchParams.get('statusOnly') === '1';

    const client = getSupabaseAdmin() || supabase;

    // Public lightweight check for market day rollover (returns date & status only, no financial totals)
    if (statusOnly && date) {
      const { data, error } = await client
        .from('daily_closings')
        .select('date, status')
        .eq('date', date)
        .maybeSingle();

      if (error) throw error;
      return NextResponse.json({ success: true, data });
    }

    // All full financial daily closing reads require verified staff auth
    const auth = await requireStaffApiAuth(req);
    if (auth.error) return auth.error;

    if (date) {
      const { data, error } = await client
        .from('daily_closings')
        .select('*')
        .eq('date', date)
        .maybeSingle();

      if (error) throw error;
      return NextResponse.json({ success: true, data });
    }

    if (prevToDate) {
      const { data, error } = await client
        .from('daily_closings')
        .select('*')
        .lt('date', prevToDate)
        .order('date', { ascending: false })
        .limit(1);

      if (error) throw error;
      return NextResponse.json({ success: true, data: data?.[0] || null });
    }

    const { data, error } = await client
      .from('daily_closings')
      .select('date, status, closed_at')
      .order('date', { ascending: false });

    if (error) throw error;
    return NextResponse.json({ success: true, data });
  } catch (err) {
    console.error('[Daily Closing GET Exception]', err);
    return NextResponse.json({ success: false, error: err.message }, { status: 500 });
  }
}

export async function POST(req) {
  try {
    const auth = await requireStaffApiAuth(req);
    if (auth.error) return auth.error;

    const body = await req.json();
    const { closingObj, txnIdsToStamp = [] } = body;

    if (!closingObj || !closingObj.date) {
      return NextResponse.json({ success: false, error: 'Missing closingObj or date' }, { status: 400 });
    }

    const adminClient = getSupabaseAdmin();
    if (!adminClient) {
      return NextResponse.json(
        { success: false, error: 'ระบบฐานข้อมูลฝั่งเซิร์ฟเวอร์ไม่พร้อมใช้งาน กรุณาติดต่อผู้ดูแลระบบ' },
        { status: 503 }
      );
    }

    const { data, error } = await adminClient
      .from('daily_closings')
      .upsert([closingObj], { onConflict: 'date' })
      .select();

    if (error) {
      console.error('[Daily Closing Upsert Error]', error);
      return NextResponse.json(
        { success: false, error: `บันทึกปิดยอดไม่สำเร็จ: ${error.message}` },
        { status: 500 }
      );
    }

    const savedRow = data?.[0];
    if (!savedRow) {
      return NextResponse.json(
        { success: false, error: 'ไม่สามารถยืนยันการบันทึกปิดยอดบนฐานข้อมูลได้' },
        { status: 500 }
      );
    }

    // Stamp closing_id on included transactions server-side
    const uniqueTxnIds = Array.isArray(txnIdsToStamp)
      ? Array.from(new Set(txnIdsToStamp.filter(Boolean)))
      : [];
    if (uniqueTxnIds.length > 0) {
      const { error: stampErr } = await adminClient
        .from('transactions')
        .update({ closing_id: savedRow.id || `CLOSE-${closingObj.date}` })
        .in('id', uniqueTxnIds);
      if (stampErr) {
        console.warn('[Daily Closing Stamp Warning]', stampErr.message);
      }
    }

    return NextResponse.json({ success: true, data: savedRow });
  } catch (err) {
    console.error('[Daily Closing POST Exception]', err);
    return NextResponse.json({ success: false, error: err.message }, { status: 500 });
  }
}

export async function DELETE(req) {
  try {
    const auth = await requireStaffApiAuth(req, { allowedRoles: ['super_admin', 'admin'] });
    if (auth.error) return auth.error;

    const { searchParams } = new URL(req.url);
    const date = (searchParams.get('date') || '').trim();
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) {
      return NextResponse.json({ success: false, error: 'รูปแบบวันที่ไม่ถูกต้อง' }, { status: 400 });
    }

    const adminClient = getSupabaseAdmin();
    if (!adminClient) {
      return NextResponse.json(
        { success: false, error: 'ระบบฐานข้อมูลฝั่งเซิร์ฟเวอร์ไม่พร้อมใช้งาน' },
        { status: 503 }
      );
    }

    const closingId = `CLOSE-${date}`;

    // 1. Clear closing_id from transactions stamped by this closing
    const { error: unstampErr } = await adminClient
      .from('transactions')
      .update({ closing_id: null })
      .eq('closing_id', closingId);
    if (unstampErr) {
      console.warn('[Daily Closing Unstamp Warning]', unstampErr.message);
    }

    // 2. Delete the closing record from daily_closings
    const { error: delErr } = await adminClient
      .from('daily_closings')
      .delete()
      .eq('date', date);

    if (delErr) {
      console.error('[Daily Closing DELETE Error]', delErr);
      return NextResponse.json(
        { success: false, error: `ปลดล็อกการปิดยอดไม่สำเร็จ: ${delErr.message}` },
        { status: 500 }
      );
    }

    // 3. Log audit trail
    await adminClient.from('activity_logs').insert([{
      id: `ACT-UNLOCK-CLOSE-${Date.now()}`,
      timestamp: new Date().toISOString(),
      officer_name: auth.admin?.name || auth.user?.email || 'Admin',
      officer_role: auth.admin?.role || 'Admin',
      action_type: 'DAILY_CLOSING_UNLOCKED',
      details: `ปลดล็อก/ยกเลิกการปิดยอดประจำวันที่ ${date} (${closingId})`
    }]);

    return NextResponse.json({ success: true, date, message: `ปลดล็อกการปิดยอดประจำวันที่ ${date} เรียบร้อยแล้ว` });
  } catch (err) {
    console.error('[Daily Closing DELETE Exception]', err);
    return NextResponse.json({ success: false, error: err.message }, { status: 500 });
  }
}
