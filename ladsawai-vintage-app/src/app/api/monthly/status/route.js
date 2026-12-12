import { NextResponse } from 'next/server';
import { getSupabaseAdmin } from '@/lib/supabaseAdmin';
import { supabase } from '@/lib/supabase';

function getClient() {
  return getSupabaseAdmin() || supabase;
}

export async function PATCH(req) {
  try {
    const body = await req.json();
    const { id, renewal_status, move_out_date, move_out_note, note, total_price, elec_price, storage_fee, status } = body;
    if (!id) {
      return NextResponse.json({ success: false, error: 'Missing monthly booking id' }, { status: 400 });
    }

    const client = getClient();
    const updatePayload = {};
    if (renewal_status !== undefined) updatePayload.renewal_status = renewal_status;
    if (move_out_date !== undefined) updatePayload.move_out_date = move_out_date;
    if (move_out_note !== undefined) updatePayload.move_out_note = move_out_note;
    if (note !== undefined) updatePayload.note = note;
    if (total_price !== undefined) updatePayload.total_price = total_price;
    if (elec_price !== undefined) updatePayload.elec_price = elec_price;
    if (storage_fee !== undefined) updatePayload.storage_fee = storage_fee;
    if (status !== undefined) updatePayload.status = status;

    let { data, error } = await client
      .from('monthly_bookings')
      .update(updatePayload)
      .eq('id', id)
      .select()
      .single();

    if (error && (error.message?.includes('move_out_date') || error.code === 'PGRST204')) {
      const fallbackPayload = {};
      if (renewal_status !== undefined) fallbackPayload.renewal_status = renewal_status;
      if (note !== undefined) fallbackPayload.note = note;
      if (total_price !== undefined) fallbackPayload.total_price = total_price;
      if (elec_price !== undefined) fallbackPayload.elec_price = elec_price;
      if (storage_fee !== undefined) fallbackPayload.storage_fee = storage_fee;
      if (status !== undefined) fallbackPayload.status = status;

      const fallbackRes = await client
        .from('monthly_bookings')
        .update(fallbackPayload)
        .eq('id', id)
        .select()
        .single();
      data = fallbackRes.data;
      error = fallbackRes.error;
    }

    if (error) throw error;
    return NextResponse.json({ success: true, data });
  } catch (err) {
    console.error('[Monthly Status PATCH]', err);
    return NextResponse.json({ success: false, error: err.message }, { status: 500 });
  }
}
