import { formatThaiDate } from './roomContractExpiryService.js';

function fmtBaht(n) {
  const num = Number(n || 0);
  return num.toLocaleString('th-TH', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

function escapeHtml(str) {
  return String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export function generateMoveOutSettlementHTML(settlement, contract = null) {
  const moveOutThai = formatThaiDate(settlement?.move_out_date, { fullMonth: true });
  const contractDepositHeld = Number(contract?.advance_rent || 0);
  const damageDepositHeld = Number(contract?.deposit_amount || 0);
  const depositHeld = Number(settlement?.deposit_held || (contractDepositHeld + damageDepositHeld));
  const waterAmt = Number(settlement?.water_amount || 0);
  const elecAmt = Number(settlement?.elec_amount || 0);
  const unpaidRent = Number(settlement?.unpaid_rent_amount || 0);
  const damageFee = Number(settlement?.damage_fee || 0);
  const cleaningFee = Number(settlement?.cleaning_fee || 0);
  const otherDed = Number(settlement?.other_deduction || 0);
  const totalDed = Number(settlement?.total_deductions || 0);
  const netRefund = Number(settlement?.net_refund_amount ?? (depositHeld - totalDed));
  const isRefund = netRefund >= 0;
  const methodLabel = settlement?.refund_method === 'cash' ? 'เงินสด' : 'โอนผ่านบัญชีธนาคาร (SCB)';

  return `<!DOCTYPE html>
<html lang="th">
<head>
  <meta charset="UTF-8" />
  <title>ใบสรุปการย้ายออกและคืนเงินประกัน - ห้อง ${escapeHtml(settlement?.room_no)}</title>
  <link href="https://fonts.googleapis.com/css2?family=Sarabun:wght@400;600;700;800&display=swap" rel="stylesheet" />
  <style>
    @page { size: A4 portrait; margin: 15mm; }
    * { box-sizing: border-box; }
    body { font-family: 'Sarabun', sans-serif; font-size: 14px; font-weight: 600; color: #000000; line-height: 1.5; margin: 0; background: #fff; }
    .header { text-align: center; border-bottom: 2px solid #000000; padding-bottom: 10px; margin-bottom: 14px; }
    .title { font-size: 20px; font-weight: 800; color: #000000; }
    .subtitle { font-size: 12.5px; color: #111111; }
    .doc-badge { display: inline-block; margin-top: 8px; padding: 4px 16px; border: 2px solid #000000; border-radius: 6px; font-weight: 800; font-size: 15px; color: #000000; }
    .meta-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 6px 16px; background: #f8fafc; border: 1.5px solid #000000; border-radius: 8px; padding: 10px 14px; margin-bottom: 14px; font-size: 13.5px; }
    table { width: 100%; border-collapse: collapse; margin-bottom: 14px; }
    th, td { border: 1.2px solid #000000; padding: 7px 10px; color: #000000; }
    th { background: #f3e8ff; color: #000000; font-weight: 800; text-align: left; }
    .right { text-align: right; font-variant-numeric: tabular-nums; }
    .summary-box { border: 2px solid #000000; background: ${isRefund ? '#ecfdf5' : '#fef2f2'}; border-radius: 8px; padding: 12px 16px; margin-bottom: 14px; display: flex; justify-content: space-between; align-items: center; }
    .summary-label { font-weight: 800; font-size: 15px; color: #000000; }
    .summary-val { font-weight: 800; font-size: 20px; color: #000000; }
    .note-box { border: 1.5px dashed #000000; border-radius: 6px; padding: 8px 12px; font-size: 13.5px; margin-bottom: 24px; background: #fff; color: #000000; }
    .sig-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 28px; margin-top: 32px; text-align: center; }
    .sig-line { border-bottom: 1.5px dotted #000000; height: 42px; margin: 0 24px 6px; }
    @media print { body { -webkit-print-color-adjust: exact; print-color-adjust: exact; } }
  </style>
</head>
<body>
  <div class="header">
    <div class="title">ตลาดนัดลาดสวายวินเทจ</div>
    <div class="subtitle">เลขที่ 52/34 หมู่ 5 ตำบลลาดสวาย อำเภอลำลูกกา จังหวัดปทุมธานี 12150 · โทร. 092-869-7774</div>
    <div class="doc-badge">ใบสรุปการย้ายออกและคืนเงินประกันห้องเช่า</div>
  </div>

  <div class="meta-grid">
    <div><strong>หมายเลขห้องเช่า:</strong> ${escapeHtml(settlement?.room_no || '-')}</div>
    <div><strong>วันที่ย้ายออก:</strong> ${escapeHtml(moveOutThai)}</div>
    <div><strong>ชื่อผู้เช่า:</strong> ${escapeHtml(settlement?.tenant_name || contract?.tenant_name || '-')}</div>
    <div><strong>เลขที่สัญญา:</strong> ${escapeHtml(contract?.contract_no || '-')}</div>
    <div><strong>ช่องทางการชำระ/คืนเงิน:</strong> ${escapeHtml(methodLabel)}</div>
    <div><strong>ผู้ตรวจสอบห้อง:</strong> ${escapeHtml(settlement?.processed_by || 'เจ้าหน้าที่ตลาด')}</div>
  </div>

  <table>
    <thead>
      <tr>
        <th style="width:65%;">รายการคำนวณสรุปวันย้ายออก</th>
        <th class="right" style="width:35%;">จำนวนเงิน (บาท)</th>
      </tr>
    </thead>
    <tbody>
      <tr style="background:#f0fdf4; font-weight:700;">
        <td>
          รวมเงินประกันที่ผู้เช่าวางไว้ตามสัญญา
          ${contractDepositHeld > 0 || damageDepositHeld > 0
            ? `<div style="font-size:12px; font-weight:600; color:#065f46;">(เงินประกันสัญญา ${fmtBaht(contractDepositHeld)} บ. + เงินประกันความเสียหาย ${fmtBaht(damageDepositHeld)} บ.)</div>`
            : ''}
        </td>
        <td class="right">+ ${fmtBaht(depositHeld)}</td>
      </tr>
      <tr>
        <td>หัก ค่าน้ำประปาวันย้ายออก (เลข ${Number(settlement?.prev_water || 0).toLocaleString()} → ${Number(settlement?.final_water || 0).toLocaleString()})</td>
        <td class="right">- ${fmtBaht(waterAmt)}</td>
      </tr>
      <tr>
        <td>หัก ค่าไฟฟ้าวันย้ายออก (เลข ${Number(settlement?.prev_elec || 0).toLocaleString()} → ${Number(settlement?.final_elec || 0).toLocaleString()})</td>
        <td class="right">- ${fmtBaht(elecAmt)}</td>
      </tr>
      <tr>
        <td>หัก ค่าเช่าและค่าบริการค้างชำระ</td>
        <td class="right">- ${fmtBaht(unpaidRent)}</td>
      </tr>
      <tr>
        <td>หัก ค่าซ่อมแซมความเสียหายทรัพย์สิน</td>
        <td class="right">- ${fmtBaht(damageFee)}</td>
      </tr>
      <tr>
        <td>หัก ค่าทำความสะอาดห้องเช่า</td>
        <td class="right">- ${fmtBaht(cleaningFee)}</td>
      </tr>
      <tr>
        <td>หัก ค่าใช้จ่ายอื่นๆ</td>
        <td class="right">- ${fmtBaht(otherDed)}</td>
      </tr>
      <tr style="background:#fef2f2; font-weight:700;">
        <td>รวมรายการหักทั้งสิ้น</td>
        <td class="right">- ${fmtBaht(totalDed)}</td>
      </tr>
    </tbody>
  </table>

  <div class="summary-box">
    <div class="summary-label">
      ${isRefund ? 'ยอดเงินประกันสุทธิที่คืนให้ผู้เช่า' : 'ยอดส่วนต่างที่ผู้เช่าต้องชำระเพิ่มเติม'}
    </div>
    <div class="summary-val">${fmtBaht(Math.abs(netRefund))} บาท</div>
  </div>

  <div class="note-box">
    <strong>หมายเหตุ / รายละเอียดการตรวจรับมอบห้อง:</strong>
    ${escapeHtml(settlement?.note || 'ตรวจรับมอบห้องเช่าและกุญแจเรียบร้อยแล้ว คู่สัญญาทั้งสองฝ่ายตกลงตามยอดสรุปข้างต้น')}
  </div>

  <div class="sig-grid">
    <div>
      <div class="sig-line"></div>
      <div><strong>(${escapeHtml(settlement?.processed_by || '........................................')})</strong></div>
      <div style="font-size:12px; color:#4b5563;">ผู้ให้เช่า / เจ้าหน้าที่ผู้ตรวจรับห้อง</div>
      <div style="font-size:12px; color:#4b5563;">วันที่ ${escapeHtml(moveOutThai)}</div>
    </div>
    <div>
      <div class="sig-line"></div>
      <div><strong>(${escapeHtml(settlement?.tenant_name || contract?.tenant_name || '........................................')})</strong></div>
      <div style="font-size:12px; color:#4b5563;">ผู้เช่า / ผู้รับคืนเงินประกันและส่งมอบห้อง</div>
      <div style="font-size:12px; color:#4b5563;">วันที่ ${escapeHtml(moveOutThai)}</div>
    </div>
  </div>
</body>
</html>`;
}

export function printRoomMoveOutSettlementA4(settlement, contract = null) {
  const html = generateMoveOutSettlementHTML(settlement, contract);
  const w = window.open('', '_blank', 'width=850,height=1050');
  if (!w) return false;
  w.document.open();
  w.document.write(html);
  w.document.close();
  w.onload = () => {
    const ready = w.document.fonts?.ready || Promise.resolve();
    ready.then(() => {
      setTimeout(() => {
        w.focus();
        w.print();
      }, 250);
    });
  };
  return true;
}
