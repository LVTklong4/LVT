import { supabase } from '@/lib/supabase';

const MIGRATION_HINT = 'กรุณารันไฟล์ SQL 20261220_room_lifecycle_tables.sql บน Supabase SQL Editor ก่อนใช้งานฟีเจอร์นี้';

function isMissingColumnError(err) {
  return /column|does not exist|42703/i.test(String(err?.message || ''));
}

function isMissingTableError(err) {
  return /relation|does not exist|42P01|Could not find the table/i.test(String(err?.message || ''));
}

export async function fetchLifecycleRoomData() {
  const payColsFull = 'id, invoice_id, contract_id, room_id, amount, payment_method, payment_date, payment_type, slip_url, note, recorded_by, created_at';
  const payColsLegacy = 'id, invoice_id, room_id, amount, payment_method, payment_date, slip_url, note, created_at';

  const [payInit, resvRes, settleRes] = await Promise.all([
    supabase.from('room_payments').select(payColsFull).order('payment_date', { ascending: false }).limit(1000),
    supabase.from('room_reservations').select('id, room_id, room_no, customer_name, phone, citizen_id, business_type, booking_date, expected_move_in_date, deposit_amount, payment_method, slip_url, status, note, created_by, created_at, updated_at').order('created_at', { ascending: false }),
    supabase.from('room_move_out_settlements').select('id, contract_id, room_id, room_no, tenant_name, move_out_date, prev_water, final_water, water_amount, prev_elec, final_elec, elec_amount, unpaid_rent_amount, damage_fee, cleaning_fee, other_deduction, deposit_held, total_deductions, net_refund_amount, refund_method, water_photo_url, elec_photo_url, note, processed_by, created_at').order('move_out_date', { ascending: false })
  ]);

  let payRes = payInit;
  if (payRes.error && isMissingColumnError(payRes.error)) {
    payRes = await supabase.from('room_payments').select(payColsLegacy).order('payment_date', { ascending: false }).limit(1000);
  }

  return {
    roomPayments: !payRes.error && payRes.data ? payRes.data : [],
    reservations: !resvRes.error && resvRes.data ? resvRes.data : [],
    moveOutSettlements: !settleRes.error && settleRes.data ? settleRes.data : []
  };
}

export async function insertRoomPaymentRecord(payload) {
  const fullPayload = {
    invoice_id: payload.invoice_id || null,
    contract_id: payload.contract_id || null,
    room_id: payload.room_id || null,
    amount: Number(payload.amount || 0),
    payment_method: payload.payment_method || 'transfer_scb',
    payment_date: payload.payment_date || new Date().toISOString(),
    payment_type: payload.payment_type || 'monthly_rent',
    slip_url: payload.slip_url || null,
    note: payload.note || null,
    recorded_by: payload.recorded_by || 'Admin'
  };

  let { data, error } = await supabase.from('room_payments').insert([fullPayload]).select().single();

  if (error && isMissingColumnError(error)) {
    const legacyPayload = {
      invoice_id: fullPayload.invoice_id,
      room_id: fullPayload.room_id,
      amount: fullPayload.amount,
      payment_method: fullPayload.payment_method,
      payment_date: fullPayload.payment_date,
      slip_url: fullPayload.slip_url,
      note: fullPayload.note
    };
    const retry = await supabase.from('room_payments').insert([legacyPayload]).select().single();
    data = retry.data;
    error = retry.error;
  }

  if (error) {
    if (/null value in column "invoice_id"/i.test(String(error.message || ''))) {
      throw new Error(`ตาราง room_payments ยังบังคับ invoice_id (${MIGRATION_HINT})`);
    }
    throw new Error(`บันทึกรายการรับเงินไม่สำเร็จ: ${error.message}`);
  }

  return data || fullPayload;
}

export async function createRoomReservationRecord(resvData) {
  const payload = {
    room_id: resvData.room_id,
    room_no: resvData.room_no || '',
    customer_name: String(resvData.customer_name || '').trim(),
    phone: String(resvData.phone || '').trim(),
    citizen_id: resvData.citizen_id ? String(resvData.citizen_id).replace(/\D/g, '') : null,
    business_type: resvData.business_type || 'ค้าขายทั่วไป',
    booking_date: resvData.booking_date || new Date().toISOString().split('T')[0],
    expected_move_in_date: resvData.expected_move_in_date || null,
    deposit_amount: parseFloat(resvData.deposit_amount) || 0,
    payment_method: resvData.payment_method || 'transfer_scb',
    slip_url: resvData.slip_url || null,
    status: 'reserved',
    note: resvData.note || '',
    created_by: resvData.created_by || 'Admin'
  };

  const { data, error } = await supabase
    .from('room_reservations')
    .insert([payload])
    .select()
    .single();

  if (error) {
    if (isMissingTableError(error)) {
      throw new Error(`ยังไม่พบตาราง room_reservations (${MIGRATION_HINT})`);
    }
    throw new Error(`บันทึกการจองห้องไม่สำเร็จ: ${error.message}`);
  }

  return data;
}

export async function updateRoomReservationStatus(reservationId, status) {
  const { error } = await supabase
    .from('room_reservations')
    .update({ status, updated_at: new Date().toISOString() })
    .eq('id', reservationId);

  if (error) {
    throw new Error(`อัปเดตสถานะการจองไม่สำเร็จ: ${error.message}`);
  }
}

export async function insertMoveOutSettlementRecord(settlementData) {
  const payload = {
    contract_id: settlementData.contract_id,
    room_id: settlementData.room_id,
    room_no: settlementData.room_no || '',
    tenant_name: settlementData.tenant_name || '',
    move_out_date: settlementData.move_out_date || new Date().toISOString().split('T')[0],
    prev_water: parseFloat(settlementData.prev_water) || 0,
    final_water: parseFloat(settlementData.final_water) || 0,
    water_amount: parseFloat(settlementData.water_amount) || 0,
    prev_elec: parseFloat(settlementData.prev_elec) || 0,
    final_elec: parseFloat(settlementData.final_elec) || 0,
    elec_amount: parseFloat(settlementData.elec_amount) || 0,
    unpaid_rent_amount: parseFloat(settlementData.unpaid_rent_amount) || 0,
    damage_fee: parseFloat(settlementData.damage_fee) || 0,
    cleaning_fee: parseFloat(settlementData.cleaning_fee) || 0,
    other_deduction: parseFloat(settlementData.other_deduction) || 0,
    deposit_held: parseFloat(settlementData.deposit_held) || 0,
    total_deductions: parseFloat(settlementData.total_deductions) || 0,
    net_refund_amount: parseFloat(settlementData.net_refund_amount) || 0,
    refund_method: settlementData.refund_method || 'transfer_scb',
    water_photo_url: settlementData.water_photo_url || null,
    elec_photo_url: settlementData.elec_photo_url || null,
    note: settlementData.note || '',
    processed_by: settlementData.processed_by || 'Admin'
  };

  const { data, error } = await supabase
    .from('room_move_out_settlements')
    .insert([payload])
    .select()
    .single();

  if (error) {
    if (isMissingTableError(error)) {
      throw new Error(`ยังไม่พบตาราง room_move_out_settlements (${MIGRATION_HINT})`);
    }
    throw new Error(`บันทึกสรุปการย้ายออกไม่สำเร็จ: ${error.message}`);
  }

  return data;
}
