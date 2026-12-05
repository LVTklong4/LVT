import { NextResponse } from 'next/server';
import { getSupabaseAdmin } from '@/lib/supabaseAdmin';
import { supabase } from '@/lib/supabase';
import { cleanStallName } from '@/utils/numberHelper';

const HOLD_DURATION_MS = 15 * 60 * 1000; // 15 minutes

// In-memory hold store for local dev / testing fallback when SUPABASE_SERVICE_ROLE_KEY is not configured
const memoryHolds = globalThis._lvt_active_holds || (globalThis._lvt_active_holds = new Map());

function cleanExpiredMemoryHolds() {
  const now = Date.now();
  for (const [key, val] of memoryHolds.entries()) {
    if (val.deadline && val.deadline < now) {
      memoryHolds.delete(key);
    }
  }
}

// GET: Returns active holds for a specific date (combining memory holds and Supabase holds)
// Supports optional filtering by line_user_id or phone for easy customer slip recovery
export async function GET(req) {
  try {
    cleanExpiredMemoryHolds();
    const { searchParams } = new URL(req.url);
    const date = searchParams.get('date');
    const filterLineId = searchParams.get('line_user_id')?.trim();
    const filterPhone = searchParams.get('phone')?.replace(/\D/g, '');

    const activeList = [];
    const seenBookingIds = new Set();

    const matchesFilter = (b) => {
      if (!b) return false;
      if (filterLineId && (!b.note || !b.note.includes(`LINE:${filterLineId}`))) return false;
      if (filterPhone) {
        const hasPhone = b.phone === filterPhone || (b.note && b.note.includes(`TEL:${filterPhone}`));
        if (!hasPhone) return false;
      }
      return true;
    };

    for (const [key, val] of memoryHolds.entries()) {
      if (!date || key.startsWith(`${date}:`)) {
        if (val.booking && !seenBookingIds.has(val.booking.id)) {
          if (matchesFilter(val.booking)) {
            seenBookingIds.add(val.booking.id);
            activeList.push({
              ...val.booking,
              deadline: val.deadline
            });
          }
        }
      }
    }

    const adminClient = getSupabaseAdmin();
    if (adminClient) {
      try {
        let query = adminClient
          .from('bookings')
          .select('*')
          .eq('status', 'ค้างชำระ');
        if (date) query = query.eq('date', date);

        const { data: dbBookings } = await query;
        if (dbBookings) {
          for (const b of dbBookings) {
            if (!seenBookingIds.has(b.id)) {
              if (matchesFilter(b)) {
                seenBookingIds.add(b.id);
                let deadline = null;
                if (b.note && b.note.includes('HOLD:')) {
                  const match = b.note.match(/HOLD:([^\s|]+)/);
                  if (match && match[1]) deadline = new Date(match[1]).getTime();
                }
                if (!deadline && b.created_at) {
                  deadline = new Date(b.created_at).getTime() + HOLD_DURATION_MS;
                }
                activeList.push({
                  ...b,
                  deadline
                });
              }
            }
          }
        }
      } catch (dbErr) {
        console.warn('[daily-hold GET DB query error]', dbErr.message);
      }
    }

    const approvedList = [];
    if ((filterLineId || filterPhone) && adminClient) {
      try {
        let appQuery = adminClient
          .from('bookings')
          .select('*')
          .eq('status', 'ชำระแล้ว');
        if (date) appQuery = appQuery.eq('date', date);

        const { data: appData } = await appQuery;
        if (appData) {
          for (const b of appData) {
            if (matchesFilter(b)) {
              approvedList.push(b);
            }
          }
        }
      } catch (e) {
        console.warn('[daily-hold GET approved bookings query error]', e.message);
      }
    }

    return NextResponse.json({ 
      success: true, 
      activeHolds: activeList,
      approvedBookings: approvedList 
    });
  } catch (err) {
    return NextResponse.json({ success: false, error: err.message }, { status: 500 });
  }
}

export async function POST(req) {
  try {
    cleanExpiredMemoryHolds();
    const body = await req.json();
    const {
      date,
      stall_name,
      customer_name,
      product,
      phone,
      stall_price = 0,
      total_price = 0,
      elec_unit = 0,
      elec_price = 0,
      line_user_id = ''
    } = body;

    if (!date || !stall_name || !customer_name || !phone) {
      return NextResponse.json(
        { success: false, error: 'กรุณากรอกข้อมูล วันที่, ล็อค, ชื่อผู้จอง และเบอร์โทรให้ครบถ้วน' },
        { status: 400 }
      );
    }

    const requestedStalls = String(stall_name)
      .split(',')
      .map(s => cleanStallName(s))
      .filter(Boolean);

    if (requestedStalls.length === 0) {
      return NextResponse.json({ success: false, error: 'กรุณาระบุล็อคที่ต้องการจอง' }, { status: 400 });
    }

    const now = Date.now();
    const holdExpiresAt = new Date(now + HOLD_DURATION_MS).toISOString();

    // 0. Anti-Hoarding Check: 1 LINE ID or 1 Phone can only hold 1 active unpaid booking at a time!
    const cleanPhone = String(phone).replace(/\D/g, '');
    const cleanLineId = String(line_user_id || '').trim();

    const isMatchUser = (b) => {
      if (!b || b.status !== 'ค้างชำระ') return false;
      if (date && b.date !== date) return false;
      // Match LINE ID if provided
      if (cleanLineId && cleanLineId !== '-' && b.note && b.note.includes(`LINE:${cleanLineId}`)) {
        return true;
      }
      // Match Phone
      if (cleanPhone && (b.phone === cleanPhone || (b.note && b.note.includes(`TEL:${cleanPhone}`)))) {
        return true;
      }
      return false;
    };

    // Check memory holds for active booking by same user
    for (const val of memoryHolds.values()) {
      if (val.booking && isMatchUser(val.booking) && val.deadline && now < val.deadline) {
        const remainingMin = Math.ceil((val.deadline - now) / 60000);
        return NextResponse.json({
          success: false,
          error: `ท่านมีรายการจองล็อค ${val.booking.stall_name} รอชำระเงินอยู่แล้ว (เหลือเวลาประมาณ ${remainingMin} นาที) กรุณาแนบสลิปบิลเดิมหรือรอยกเลิกก่อนทำรายการใหม่ครับ`,
          isHoardingBlock: true,
          existingBooking: val.booking
        }, { status: 400 });
      }
    }

    // 1. Check memory store for active hold on ANY of the requested stalls
    for (const st of requestedStalls) {
      const holdKey = `${date}:${st}`;
      const memHold = memoryHolds.get(holdKey);
      if (memHold && memHold.deadline && now < memHold.deadline) {
        const remainingMin = Math.ceil((memHold.deadline - now) / 60000);
        return NextResponse.json({
          success: false,
          error: `ล็อค ${st} ไม่ว่าง กำลังอยู่ในระหว่างรอโอนเงินโดยผู้จองท่านอื่น (กรุณารอประมาณ ${remainingMin} นาที หรือเลือกล็อคอื่นครับ)`
        });
      }
    }

    // 2. Check Supabase existing bookings on this date for conflict
    const client = getSupabaseAdmin() || supabase;
    const { data: existingBookings } = await client
      .from('bookings')
      .select('*')
      .eq('date', date);

    // Check Supabase for active booking by same user (Anti-Hoarding)
    for (const b of existingBookings || []) {
      if (isMatchUser(b)) {
        let deadline = null;
        if (b.note && b.note.includes('HOLD:')) {
          const match = b.note.match(/HOLD:([^\s|]+)/);
          if (match && match[1]) deadline = new Date(match[1]).getTime();
        } else if (b.created_at) {
          deadline = new Date(b.created_at).getTime() + HOLD_DURATION_MS;
        }
        if (deadline && now < deadline) {
          const remainingMin = Math.ceil((deadline - now) / 60000);
          return NextResponse.json({
            success: false,
            error: `ท่านมีรายการจองล็อค ${b.stall_name} รอชำระเงินอยู่แล้ว (เหลือเวลาประมาณ ${remainingMin} นาที) กรุณาแนบสลิปบิลเดิมหรือรอยกเลิกก่อนทำรายการใหม่ครับ`,
            isHoardingBlock: true,
            existingBooking: b
          }, { status: 400 });
        }
      }
    }

    for (const st of requestedStalls) {
      const existing = (existingBookings || []).find(b => {
        const names = String(b.stall_name || '').split(',').map(n => cleanStallName(n));
        return names.includes(st);
      });

      if (existing) {
        const isPaid = existing.status === 'ชำระแล้ว' || existing.status === 'ไม่ว่าง';
        if (isPaid) {
          return NextResponse.json({
            success: false,
            error: `ล็อค ${st} มีผู้จองและชำระเงินเรียบร้อยแล้ว กรุณาเลือกล็อคอื่นครับ`
          });
        }

        if (existing.status === 'ค้างชำระ') {
          let deadline = null;
          try {
            if (existing.note && existing.note.includes('HOLD:')) {
              const match = existing.note.match(/HOLD:([^\s|]+)/);
              if (match && match[1]) deadline = new Date(match[1]).getTime();
            } else if (existing.updated_at || existing.created_at) {
              deadline = new Date(existing.updated_at || existing.created_at).getTime() + HOLD_DURATION_MS;
            }
          } catch (e) {
            deadline = null;
          }

          if (deadline && now < deadline) {
            const remainingMin = Math.ceil((deadline - now) / 60000);
            return NextResponse.json({
              success: false,
              error: `ล็อค ${st} ไม่ว่าง กำลังอยู่ในระหว่างรอโอนเงินโดยผู้จองท่านอื่น (กรุณารอประมาณ ${remainingMin} นาที หรือเลือกล็อคอื่นครับ)`
            });
          }
        }
      }
    }

    // 3. Construct Hold Booking Object
    const combinedStalls = requestedStalls.join(', ');
    const holdNote = `HOLD:${holdExpiresAt}|TEL:${phone}|LINE:${line_user_id || '-'}|ELEC:${elec_price}B`;
    const bookingId = `DAY-${date.replace(/-/g, '')}-${requestedStalls[0]}-${now.toString().slice(-4)}`;

    const bookingPayload = {
      id: bookingId,
      date,
      stall_name: combinedStalls,
      customer_name: customer_name.trim(),
      booker_name: customer_name.trim(),
      product: product ? product.trim() : 'ทั่วไป',
      type: 'รายวัน',
      stall_price: parseFloat(stall_price) || 0,
      total_price: parseFloat(total_price) || 0,
      elec_unit: parseInt(elec_unit, 10) || 0,
      elec_price: parseFloat(elec_price) || 0,
      payment_method: 'โอนเงิน',
      status: 'ค้างชำระ', // Turns Orange on Map Grid
      note: holdNote,
      storage_fee: 0,
      updated_at: new Date().toISOString()
    };

    // Save to memory hold registry for EACH requested stall
    for (const st of requestedStalls) {
      memoryHolds.set(`${date}:${st}`, {
        booking: bookingPayload,
        deadline: now + HOLD_DURATION_MS,
        created_at: now
      });
    }

    // Try saving to Supabase DB if admin client available
    const adminClient = getSupabaseAdmin();
    if (adminClient) {
      try {
        const { data: saved, error: dbErr } = await adminClient
          .from('bookings')
          .upsert([bookingPayload], { onConflict: 'id' })
          .select()
          .single();
        if (!dbErr && saved) {
          bookingPayload.id = saved.id;
        }
      } catch (dbErr) {
        console.warn('[daily-hold] Supabase write skipped, kept in active hold memory:', dbErr.message);
      }
    }

    return NextResponse.json({
      success: true,
      booking: bookingPayload,
      deadline: now + HOLD_DURATION_MS,
      expiresAt: holdExpiresAt
    });
  } catch (err) {
    console.error('[daily-hold POST error]', err);
    return NextResponse.json({ success: false, error: err.message }, { status: 500 });
  }
}

// PATCH: Customer submits slip, or staff updates status
export async function PATCH(req) {
  try {
    cleanExpiredMemoryHolds();
    const body = await req.json();
    const { bookingId, action, staffNote } = body;

    if (!bookingId) {
      return NextResponse.json({ success: false, error: 'Missing bookingId' }, { status: 400 });
    }

    // Find in memory holds if exists
    const matchingKeys = [];
    let currentBooking = null;
    for (const [key, val] of memoryHolds.entries()) {
      if (val.booking?.id === bookingId) {
        matchingKeys.push(key);
        currentBooking = val.booking;
      }
    }

    // Customer attaches slip
    if (action === 'submit_slip') {
      const slipUrl = body.slip_url || body.slipUrl || '';
      const updatedNote = `${currentBooking?.note || ''} | SLIP_SUBMITTED:${new Date().toISOString()}${slipUrl ? ` | SLIP_URL:${slipUrl}` : ''}`;
      if (currentBooking) {
        currentBooking.note = updatedNote;
        if (slipUrl) currentBooking.slip_url = slipUrl;
        currentBooking.updated_at = new Date().toISOString();
      }

      const adminClient = getSupabaseAdmin();
      if (adminClient) {
        const updatePayload = { note: updatedNote, updated_at: new Date().toISOString() };
        if (slipUrl) updatePayload.slip_url = slipUrl;
        try {
          await adminClient
            .from('bookings')
            .update(updatePayload)
            .eq('id', bookingId);
        } catch (dbErr) {
          console.warn('[daily-hold submit_slip DB update error]', dbErr.message);
        }
      }

      return NextResponse.json({
        success: true,
        booking: currentBooking || { id: bookingId, note: updatedNote, slip_url: slipUrl }
      });
    }

    // Staff approves booking
    if (action === 'approve') {
      const updatedNote = `${currentBooking?.note || ''} | APPROVED_BY_STAFF:${new Date().toISOString()} ${staffNote || ''}`.trim();
      if (currentBooking) {
        currentBooking.status = 'ชำระแล้ว';
        currentBooking.note = updatedNote;
        currentBooking.updated_at = new Date().toISOString();
      }

      // Also remove from memory hold registry so it is no longer pending
      for (const k of matchingKeys) {
        memoryHolds.delete(k);
      }

      const adminClient = getSupabaseAdmin();
      if (adminClient) {
        await adminClient
          .from('bookings')
          .update({ status: 'ชำระแล้ว', note: updatedNote, updated_at: new Date().toISOString() })
          .eq('id', bookingId);
      }

      return NextResponse.json({
        success: true,
        booking: currentBooking || { id: bookingId, status: 'ชำระแล้ว' }
      });
    }

    // Staff releases/cancels hold
    if (action === 'release' || action === 'cancel') {
      for (const k of matchingKeys) {
        memoryHolds.delete(k);
      }

      const adminClient = getSupabaseAdmin();
      if (adminClient) {
        await adminClient
          .from('bookings')
          .delete()
          .eq('id', bookingId);
      }

      return NextResponse.json({ success: true, message: 'ปล่อยล็อคว่างเรียบร้อยแล้ว' });
    }

    return NextResponse.json({ success: false, error: 'Unknown action' }, { status: 400 });
  } catch (err) {
    console.error('[daily-hold PATCH error]', err);
    return NextResponse.json({ success: false, error: err.message }, { status: 500 });
  }
}
