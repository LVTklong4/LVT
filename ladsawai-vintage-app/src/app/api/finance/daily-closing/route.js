import { NextResponse } from 'next/server';
import { getSupabaseAdmin } from '@/lib/supabaseAdmin';
import { supabase } from '@/lib/supabase';

// Strict white-list of columns that actually exist in public.daily_closings table
const VALID_DAILY_CLOSING_COLUMNS = [
  'id',
  'date',
  'status',
  'float_amount',
  'counted_cash',
  'cash_shortage_surplus',
  'discrepancy_note',
  'system_daily_income',
  'system_monthly_income',
  'system_klongthom_income',
  'system_storage_income',
  'system_other_income',
  'system_total_expenses',
  'system_cash_in',
  'system_transfer_in',
  'system_cash_out',
  'system_transfer_out',
  'closed_by',
  'closed_at'
];

function sanitizeForDatabase(obj) {
  if (!obj) return {};
  const clean = {};
  for (const key of VALID_DAILY_CLOSING_COLUMNS) {
    if (obj[key] !== undefined) {
      clean[key] = obj[key];
    }
  }
  return clean;
}

export async function GET(req) {
  try {
    const { searchParams } = new URL(req.url);
    const date = searchParams.get('date');
    const type = searchParams.get('type') || 'market';
    const prevToDate = searchParams.get('prevToDate');

    const client = getSupabaseAdmin() || supabase;

    if (date) {
      const { data, error } = await client
        .from('daily_closings')
        .select('*')
        .eq('date', date)
        .maybeSingle();

      if (error) throw error;
      if (!data) return NextResponse.json({ success: true, data: null });

      // Check if discrepancy_note contains room closing data
      let roomClosing = null;
      let cleanNote = data.discrepancy_note || '';
      if (data.discrepancy_note && data.discrepancy_note.includes('__ROOM_CLOSING_START__')) {
        const match = data.discrepancy_note.match(/__ROOM_CLOSING_START__([\s\S]*?)__ROOM_CLOSING_END__/);
        if (match && match[1]) {
          try {
            roomClosing = JSON.parse(match[1]);
          } catch (e) {}
        }
        cleanNote = data.discrepancy_note.replace(/__ROOM_CLOSING_START__[\s\S]*?__ROOM_CLOSING_END__/g, '').trim();
      }

      if (type === 'room') {
        return NextResponse.json({ success: true, data: roomClosing });
      }

      return NextResponse.json({
        success: true,
        data: {
          ...data,
          discrepancy_note: cleanNote,
          room_closing: roomClosing
        }
      });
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
    const body = await req.json();
    const { closingObj } = body;

    if (!closingObj || !closingObj.date) {
      return NextResponse.json({ success: false, error: 'Missing closingObj or date' }, { status: 400 });
    }

    const adminClient = getSupabaseAdmin();
    const client = adminClient || supabase;

    // Fetch existing row for that date to preserve other closing session
    const { data: existingRow } = await client
      .from('daily_closings')
      .select('*')
      .eq('date', closingObj.date)
      .maybeSingle();

    if (closingObj.closing_type === 'room') {
      let existingMarketNote = existingRow?.discrepancy_note || '';
      if (existingMarketNote.includes('__ROOM_CLOSING_START__')) {
        existingMarketNote = existingMarketNote.replace(/__ROOM_CLOSING_START__[\s\S]*?__ROOM_CLOSING_END__/g, '').trim();
      }
      const roomTag = `__ROOM_CLOSING_START__${JSON.stringify(closingObj)}__ROOM_CLOSING_END__`;
      const mergedNote = existingMarketNote ? `${existingMarketNote}\n${roomTag}` : roomTag;

      const rowToUpsert = existingRow ? {
        ...existingRow,
        discrepancy_note: mergedNote
      } : {
        id: `CLOSE-${closingObj.date}`,
        date: closingObj.date,
        status: 'CLOSED',
        discrepancy_note: mergedNote,
        closed_by: closingObj.closed_by || 'Admin',
        closed_at: closingObj.closed_at || new Date().toISOString()
      };

      const cleanRow = sanitizeForDatabase(rowToUpsert);

      const { data, error } = await client
        .from('daily_closings')
        .upsert([cleanRow], { onConflict: 'date' })
        .select();

      if (error) {
        console.warn('[Room Daily Closing Upsert Notice]', error.message);
      }

      return NextResponse.json({ success: true, data: closingObj });
    } else {
      // Market closing
      let existingRoomTag = '';
      if (existingRow?.discrepancy_note?.includes('__ROOM_CLOSING_START__')) {
        const match = existingRow.discrepancy_note.match(/__ROOM_CLOSING_START__[\s\S]*?__ROOM_CLOSING_END__/);
        if (match) existingRoomTag = match[0];
      }

      let userNote = closingObj.discrepancy_note || '';
      if (userNote.includes('__ROOM_CLOSING_START__')) {
        userNote = userNote.replace(/__ROOM_CLOSING_START__[\s\S]*?__ROOM_CLOSING_END__/g, '').trim();
      }

      const mergedNote = existingRoomTag ? (userNote ? `${userNote}\n${existingRoomTag}` : existingRoomTag) : userNote;

      const rowToUpsert = {
        ...closingObj,
        discrepancy_note: mergedNote
      };

      const cleanRow = sanitizeForDatabase(rowToUpsert);

      const { data, error } = await client
        .from('daily_closings')
        .upsert([cleanRow], { onConflict: 'date' })
        .select();

      if (error) {
        console.warn('[Market Daily Closing Upsert Notice]', error.message);
      }

      return NextResponse.json({ success: true, data: data?.[0] || closingObj });
    }
  } catch (err) {
    console.error('[Daily Closing POST Exception]', err);
    return NextResponse.json({ success: false, error: err.message }, { status: 500 });
  }
}
