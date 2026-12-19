import { supabase } from '@/lib/supabase';

function fmtThaiDate(isoStr) {
  if (!isoStr) return '-';
  const d = new Date(`${String(isoStr).slice(0, 10)}T00:00:00+07:00`);
  if (isNaN(d.getTime())) return String(isoStr);
  return d.toLocaleDateString('th-TH', { day: 'numeric', month: 'short', year: '2-digit' });
}

function fmtMoney(n) {
  const num = Number(n || 0);
  return num.toLocaleString('th-TH', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

/**
 * Searches real payment records across Supabase tables for a specific customer
 * over an arbitrary historical range (e.g., 3 months, 6 months, 1 year),
 * even after daily `bookings` rows have been archived/purged.
 */
export async function searchRetroactivePayments({ query = '', scope = 'all', startDate, endDate }) {
  const q = String(query || '').trim().toLowerCase();
  if (!q) return [];

  const results = [];

  // 1. Market Monthly & Daily/Storage transactions (from `monthly_bookings` + `transactions`)
  if (scope === 'all' || scope === 'monthly' || scope === 'daily') {
    const { data: monthlyRows } = await supabase
      .from('monthly_bookings')
      .select('id, booker_name, phone, stalls, booking_month, product')
      .order('start_date', { ascending: false })
      .limit(1000);

    const matchedMonthlyMap = new Map();
    (monthlyRows || []).forEach((m) => {
      const hay = `${m.booker_name || ''} ${m.phone || ''} ${m.stalls || ''} ${m.product || ''}`.toLowerCase();
      if (hay.includes(q)) {
        matchedMonthlyMap.set(m.id, m);
      }
    });

    let txnQuery = supabase
      .from('transactions')
      .select('id, booking_ref, date, category, total_amount, method, note, timestamp, bill_type')
      .order('date', { ascending: false })
      .limit(2000);
    if (startDate) txnQuery = txnQuery.gte('date', startDate);
    if (endDate) txnQuery = txnQuery.lte('date', endDate);

    const { data: txns } = await txnQuery;

    (txns || []).forEach((t) => {
      const isExp =
        t.bill_type === 'รายจ่าย' ||
        t.bill_type === 'expenses' ||
        String(t.category || '').includes('จ่าย') ||
        String(t.category || '').includes('ค่าจ้าง') ||
        String(t.category || '').includes('ค่าซ่อม');
      if (isExp) return;

      const monthlyMatch = t.booking_ref ? matchedMonthlyMap.get(t.booking_ref) : null;
      const isMonthlyTxn = Boolean(monthlyMatch) || String(t.bill_type || '').toLowerCase().includes('monthly') || String(t.category || '').includes('รายเดือน');

      if (scope === 'monthly' && !isMonthlyTxn) return;
      if (scope === 'daily' && isMonthlyTxn) return;

      const textHay = `${t.note || ''} ${t.booking_ref || ''} ${t.category || ''}`.toLowerCase();
      if (!monthlyMatch && !textHay.includes(q)) return;

      const amt = Number(t.total_amount || 0);
      if (amt <= 0) return;

      results.push({
        id: `mkt-${t.id}`,
        date: String(t.date || t.timestamp || '').slice(0, 10),
        typeLabel: isMonthlyTxn ? 'รายเดือน' : (t.bill_type === 'Storage' || String(t.category || '').includes('ฝากของ') ? 'ฝากของ' : 'รายวัน/นอกผัง'),
        customerName: monthlyMatch?.booker_name || t.category || 'ผู้ค้าตลาด',
        refLabel: monthlyMatch?.stalls ? `ล็อค ${String(monthlyMatch.stalls).replace(/[\[\]]/g, '')}` : (t.booking_ref || '-'),
        method: t.method || 'เงินสด',
        amount: amt,
        note: t.note || ''
      });
    });
  }

  // 2. Room Rental payments (`rooms` + `room_contracts` + `room_payments`)
  if (scope === 'all' || scope === 'room') {
    const [roomsRes, contractsRes, paymentsRes] = await Promise.all([
      supabase.from('rooms').select('id, room_no'),
      supabase.from('room_contracts').select('id, room_id, room_no, tenant_name, phone'),
      (() => {
        let pq = supabase
          .from('room_payments')
          .select('id, room_id, invoice_id, amount, payment_method, payment_date, created_at, note')
          .order('payment_date', { ascending: false })
          .limit(1000);
        if (startDate) pq = pq.gte('payment_date', `${startDate}T00:00:00`);
        if (endDate) pq = pq.lte('payment_date', `${endDate}T23:59:59`);
        return pq;
      })()
    ]);

    const roomNoById = new Map((roomsRes.data || []).map((r) => [r.id, r.room_no]));
    const contractByRoomId = new Map();
    (contractsRes.data || []).forEach((c) => {
      if (c.room_id && !contractByRoomId.has(c.room_id)) contractByRoomId.set(c.room_id, c);
    });

    (paymentsRes.data || []).forEach((p) => {
      const c = contractByRoomId.get(p.room_id);
      const roomNo = roomNoById.get(p.room_id) || c?.room_no || '-';
      const hay = `${c?.tenant_name || ''} ${c?.phone || ''} ${roomNo} ${p.note || ''}`.toLowerCase();
      if (!hay.includes(q)) return;

      const amt = Number(p.amount || 0);
      if (amt <= 0) return;

      results.push({
        id: `room-${p.id}`,
        date: String(p.payment_date || p.created_at || '').slice(0, 10),
        typeLabel: 'ห้องเช่า',
        customerName: c?.tenant_name || 'ผู้เช่าห้องเช่า',
        refLabel: `ห้อง ${roomNo}`,
        method: p.payment_method === 'cash' ? 'เงินสด' : 'โอนเงิน',
        amount: amt,
        note: p.note || ''
      });
    });
  }

  results.sort((a, b) => String(b.date || '').localeCompare(String(a.date || '')));
  return results;
}

/**
 * Prints a formal A4 retroactive payment certificate for a single selected customer.
 */
export function printRetroactiveCertificateA4({ customerLabel, startDate, endDate, rows, officerName }) {
  if (!rows || rows.length === 0) return;
  const w = window.open('', '_blank', 'width=900,height=1000');
  if (!w) return;

  const totalAmount = rows.reduce((sum, r) => sum + Number(r.amount || 0), 0);
  const issueDateThai = new Date().toLocaleDateString('th-TH', { day: 'numeric', month: 'long', year: 'numeric' });
  const rowsHtml = rows
    .map(
      (r, idx) => `
      <tr>
        <td style="text-align:center;">${idx + 1}</td>
        <td>${fmtThaiDate(r.date)}</td>
        <td>${r.typeLabel}</td>
        <td>${r.refLabel}</td>
        <td>${r.note || r.customerName}</td>
        <td style="text-align:center;">${r.method}</td>
        <td style="text-align:right;font-weight:700;">${fmtMoney(r.amount)}</td>
      </tr>`
    )
    .join('');

  w.document.write(`<!DOCTYPE html><html lang="th"><head><meta charset="utf-8" />
    <title>ใบรับรองการรับชำระเงินย้อนหลัง - ${customerLabel}</title>
    <link href="https://fonts.googleapis.com/css2?family=Sarabun:wght@400;600;700;800&display=swap" rel="stylesheet" />
    <style>
      @page { size: A4; margin: 14mm; }
      body { font-family: 'Sarabun', sans-serif; color: #111; font-size: 13px; line-height: 1.5; margin: 0; }
      .header { display: flex; justify-content: space-between; align-items: flex-start; border-bottom: 2px solid #5D4037; padding-bottom: 10px; margin-bottom: 14px; }
      .brand { display: flex; gap: 10px; align-items: center; }
      .brand img { width: 52px; height: 52px; object-fit: contain; }
      .title-box { text-align: right; }
      .title { font-size: 18px; font-weight: 800; color: #4A2E1B; }
      .meta { background: #FAF6EE; border: 1px solid #D7CCC8; border-radius: 6px; padding: 10px 14px; margin-bottom: 14px; display: flex; justify-content: space-between; }
      table { width: 100%; border-collapse: collapse; font-size: 12px; }
      th, td { border: 1px solid #CCC; padding: 6px 8px; }
      th { background: #5D4037; color: #fff; font-weight: 700; }
      .total-row td { background: #FAF6EE; font-weight: 800; font-size: 13px; }
      .sign-area { margin-top: 36px; display: flex; justify-content: flex-end; }
      .sign-box { text-align: center; width: 240px; }
      .sign-line { border-bottom: 1px dotted #333; height: 34px; margin-bottom: 6px; }
    </style></head><body>
      <div class="header">
        <div class="brand">
          <img src="/logo.png" alt="Logo" />
          <div>
            <div style="font-size:17px;font-weight:800;">ตลาดนัดลาดสวายวินเทจ</div>
            <div style="font-size:11px;color:#555;">เลขที่ 52/34 หมู่ 5 ตำบลลาดสวาย อำเภอลำลูกกา จังหวัดปทุมธานี 12150</div>
            <div style="font-size:11px;color:#555;">โทร. 092-869-7774, 092-869-7775</div>
          </div>
        </div>
        <div class="title-box">
          <div class="title">ใบสรุปและรับรองการรับชำระเงินย้อนหลัง</div>
          <div style="font-size:11px;color:#555;">วันที่ออกเอกสาร: ${issueDateThai}</div>
        </div>
      </div>
      <div class="meta">
        <div>
          <div><strong>ผู้ชำระเงิน / คำค้นอ้างอิง:</strong> ${customerLabel}</div>
          <div><strong>จำนวนรายการที่รับรอง:</strong> ${rows.length.toLocaleString()} รายการ</div>
        </div>
        <div style="text-align:right;">
          <div><strong>ช่วงเวลาตรวจสอบ:</strong> ${fmtThaiDate(startDate)} ถึง ${fmtThaiDate(endDate)}</div>
          <div><strong>ยอดชำระรวมทั้งสิ้น:</strong> <span style="font-size:15px;font-weight:800;color:#047857;">${fmtMoney(totalAmount)} บาท</span></div>
        </div>
      </div>
      <table>
        <thead>
          <tr>
            <th style="width:40px;">ลำดับ</th>
            <th style="width:90px;">วันที่</th>
            <th style="width:95px;">ประเภท</th>
            <th style="width:95px;">ล็อค / ห้อง</th>
            <th>รายละเอียด</th>
            <th style="width:75px;">ช่องทาง</th>
            <th style="width:95px;">จำนวนเงิน (บาท)</th>
          </tr>
        </thead>
        <tbody>
          ${rowsHtml}
          <tr class="total-row">
            <td colspan="6" style="text-align:right;">รวมยอดชำระเงินทั้งสิ้น</td>
            <td style="text-align:right;color:#047857;">${fmtMoney(totalAmount)}</td>
          </tr>
        </tbody>
      </table>
      <div class="sign-area">
        <div class="sign-box">
          <div class="sign-line"></div>
          <div>( ${officerName || 'เจ้าหน้าที่ผู้รับรอง'} )</div>
          <div style="font-size:11px;color:#555;">ผู้รับรองเอกสาร • ตลาดนัดลาดสวายวินเทจ</div>
        </div>
      </div>
      <script>window.onload=()=>setTimeout(()=>window.print(),250)</script>
    </body></html>`);
  w.document.close();
}
