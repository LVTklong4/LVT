export const ROOM_PAYMENT_TYPE_LABELS = {
  monthly_rent: 'ค่าเช่าและน้ำ-ไฟรายเดือน',
  move_in_deposit: 'เงินประกันแรกเข้า (สัญญา+ความเสียหาย)',
  booking_deposit: 'เงินมัดจำจองห้อง',
  deposit_refund: 'คืนเงินประกันวันย้ายออก'
};

export function formatRoomPaymentType(type) {
  return ROOM_PAYMENT_TYPE_LABELS[type] || 'ค่าเช่าห้องเช่า';
}

export function formatRoomPaymentMethod(method) {
  if (!method) return 'โอนจ่าย SCB';
  const m = String(method).toLowerCase();
  if (m === 'cash' || m.includes('เงินสด')) return 'เงินสด';
  return 'โอนจ่าย SCB';
}

/**
 * Computes financial summary strictly from room rental tables (SCB pocket only).
 */
export function computeRoomFinanceSummary({
  rooms = [],
  contracts = [],
  invoices = [],
  roomPayments = [],
  reservations = [],
  periodMode = 'month', // 'month' | 'year'
  selectedMonth = '',
  selectedYear = '',
  paymentTypeFilter = 'all'
}) {
  const periodPrefix =
    periodMode === 'year'
      ? String(selectedYear || selectedMonth.slice(0, 4))
      : String(selectedMonth || '').slice(0, 7);

  const roomById = new Map((rooms || []).map((r) => [r.id, r]));
  const contractById = new Map((contracts || []).map((c) => [c.id, c]));
  const activeContractByRoomId = new Map();
  (contracts || []).forEach((c) => {
    if (c.status === 'active' && c.room_id && !activeContractByRoomId.has(c.room_id)) {
      activeContractByRoomId.set(c.room_id, c);
    }
  });

  const periodPaymentsAll = (roomPayments || []).filter((p) => {
    const dt = String(p.payment_date || p.created_at || '').slice(0, 10);
    return periodPrefix ? dt.startsWith(periodPrefix) : true;
  });

  const filteredPayments = periodPaymentsAll.filter((p) => {
    if (paymentTypeFilter === 'all') return true;
    const t = p.payment_type || 'monthly_rent';
    return t === paymentTypeFilter;
  });

  let totalCash = 0;
  let totalTransfer = 0;
  let totalRefunded = 0;
  const byType = {
    monthly_rent: 0,
    move_in_deposit: 0,
    booking_deposit: 0,
    deposit_refund: 0
  };

  for (const p of periodPaymentsAll) {
    const amt = Number(p.amount || 0);
    const pType = p.payment_type || 'monthly_rent';
    if (pType === 'deposit_refund' || amt < 0) {
      totalRefunded += Math.abs(amt);
      byType.deposit_refund += Math.abs(amt);
      continue;
    }
    byType[pType] = (byType[pType] || 0) + amt;
    if (String(p.payment_method || '').toLowerCase() === 'cash') {
      totalCash += amt;
    } else {
      totalTransfer += amt;
    }
  }

  const periodInvoices = (invoices || []).filter((inv) => {
    const bm = String(inv.billing_month || '');
    return periodPrefix ? bm.startsWith(periodPrefix) : true;
  });

  let totalInvoiced = 0;
  let totalOutstanding = 0;
  const unpaidInvoices = [];

  for (const inv of periodInvoices) {
    const total = Number(inv.total_amount || 0);
    const paid = Number(inv.paid_amount || 0);
    const remaining = Math.max(0, total - paid);
    totalInvoiced += total;
    if (inv.payment_status !== 'paid' && remaining > 0) {
      totalOutstanding += remaining;
      const room = roomById.get(inv.room_id);
      const contract = contractById.get(inv.contract_id) || activeContractByRoomId.get(inv.room_id);
      unpaidInvoices.push({
        invoice: inv,
        room,
        contract,
        remaining
      });
    }
  }

  const seenActiveRooms = new Set();
  let totalDepositsHeld = 0;
  for (const c of contracts || []) {
    if (c.status !== 'active') continue;
    const key = c.room_id || c.room_no || c.id;
    if (seenActiveRooms.has(key)) continue;
    seenActiveRooms.add(key);
    totalDepositsHeld += Number(c.advance_rent || 0) + Number(c.deposit_amount || 0);
  }

  const activeReservations = (reservations || []).filter((r) => r.status === 'reserved');
  const totalReservationDeposits = activeReservations.reduce(
    (sum, r) => sum + Number(r.deposit_amount || 0),
    0
  );

  const enrichedPayments = filteredPayments.map((p) => {
    const room = roomById.get(p.room_id);
    const contract = contractById.get(p.contract_id) || activeContractByRoomId.get(p.room_id);
    return {
      ...p,
      room_no: room?.room_no || contract?.room_no || '-',
      tenant_name: contract?.tenant_name || '-',
      payment_type_label: formatRoomPaymentType(p.payment_type || 'monthly_rent'),
      payment_method_label: formatRoomPaymentMethod(p.payment_method)
    };
  });

  return {
    periodPrefix,
    totalCash,
    totalTransfer,
    totalCollected: totalCash + totalTransfer,
    totalRefunded,
    totalInvoiced,
    totalOutstanding,
    unpaidInvoices,
    totalDepositsHeld,
    totalReservationDeposits,
    activeReservationsCount: activeReservations.length,
    byType,
    payments: enrichedPayments
  };
}

function escapeCsvCell(val) {
  const s = String(val ?? '');
  if (/[",\n\r]/.test(s)) {
    return `"${s.replace(/"/g, '""')}"`;
  }
  return s;
}

/**
 * Exports room payments ledger as UTF-8 BOM CSV for Excel / Google Sheets.
 */
export function exportRoomPaymentsCsv(payments = [], periodLabel = 'room-ledger') {
  const headers = ['วันที่ชำระ', 'เลขห้อง', 'ผู้เช่า', 'ประเภทการรับเงิน', 'ช่องทาง', 'จำนวนเงิน (บาท)', 'ผู้บันทึก', 'หมายเหตุ'];
  const rows = payments.map((p) => [
    String(p.payment_date || p.created_at || '').slice(0, 10),
    p.room_no || '-',
    p.tenant_name || '-',
    p.payment_type_label || formatRoomPaymentType(p.payment_type),
    p.payment_method_label || formatRoomPaymentMethod(p.payment_method),
    Number(p.amount || 0).toFixed(2),
    p.recorded_by || '-',
    p.note || ''
  ]);

  const csvContent =
    '\uFEFF' +
    [headers, ...rows].map((row) => row.map(escapeCsvCell).join(',')).join('\r\n');

  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `room-finance-${String(periodLabel).replace(/[^a-zA-Z0-9_-]/g, '_')}.csv`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
