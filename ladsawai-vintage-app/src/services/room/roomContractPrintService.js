/**
 * A4 3-Page Print-Ready Room Rental Contract Generator
 * Matches the official Lad Sawai Vintage Market Room Lease Agreement (Clauses 1-12)
 */

function formatThaiFullDate(dateInput) {
  if (!dateInput) return '-';
  const d = new Date(dateInput);
  if (isNaN(d.getTime())) return String(dateInput);
  return d.toLocaleDateString('th-TH', {
    timeZone: 'Asia/Bangkok',
    day: 'numeric',
    month: 'long',
    year: 'numeric'
  });
}

function formatMoney(val) {
  const n = parseFloat(val);
  if (isNaN(n) || n === 0) return '0';
  return n.toLocaleString('th-TH', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

export function generateRoomContractHTML(contract = {}) {
  const madeDate = formatThaiFullDate(contract.created_at || contract.start_date || new Date());
  const startDate = formatThaiFullDate(contract.start_date);
  const endDate = contract.end_date ? formatThaiFullDate(contract.end_date) : 'ไม่มีกำหนด (ต่ออายุรายเดือน)';
  const roomNo = contract.room_no || '-';
  const tenantName = contract.tenant_name || '-';
  const tenantAddress = contract.address || '-';
  const tenantPhone = contract.phone || '-';
  const tenantEmail = contract.tenant_email || '';
  const businessType = contract.business_type || '';
  const rentAmount = formatMoney(contract.rent_amount);
  const contractDeposit = formatMoney(contract.advance_rent);
  const damageDeposit = formatMoney(contract.deposit_amount);
  const initElec = contract.init_elec_meter ?? '';
  const initWater = contract.init_water_meter ?? '';

  const lessorSigImg = contract.lessor_signature
    ? `<img src="${contract.lessor_signature}" alt="ลายเซ็นผู้ให้เช่า" style="max-height:46px; max-width:160px; object-fit:contain; display:block; margin:0 auto;" />`
    : `<div style="height:36px;"></div>`;

  const tenantSigImg = contract.tenant_signature
    ? `<img src="${contract.tenant_signature}" alt="ลายเซ็นผู้เช่า" style="max-height:46px; max-width:160px; object-fit:contain; display:block; margin:0 auto;" />`
    : `<div style="height:36px;"></div>`;

  const witness1SigImg = contract.witness1_signature
    ? `<img src="${contract.witness1_signature}" alt="ลายเซ็นพยาน 1" style="max-height:42px; max-width:150px; object-fit:contain; display:block; margin:0 auto;" />`
    : `<div style="height:32px;"></div>`;

  const witness2SigImg = contract.witness2_signature
    ? `<img src="${contract.witness2_signature}" alt="ลายเซ็นพยาน 2" style="max-height:42px; max-width:150px; object-fit:contain; display:block; margin:0 auto;" />`
    : `<div style="height:32px;"></div>`;

  return `<!DOCTYPE html>
<html lang="th">
<head>
  <meta charset="UTF-8" />
  <title>สัญญาเช่าห้องตลาดนัดลาดสวายวินเทจ - ${roomNo}</title>
  <link href="https://fonts.googleapis.com/css2?family=Sarabun:wght@400;600;700;800&display=swap" rel="stylesheet" />
  <style>
    @page {
      size: A4 portrait;
      margin: 14mm 16mm;
    }
    * { box-sizing: border-box; }
    body {
      font-family: 'Sarabun', 'TH Sarabun New', sans-serif;
      font-size: 13.5px;
      line-height: 1.55;
      color: #111827;
      margin: 0;
      padding: 0;
      background: #ffffff;
    }
    .page {
      width: 100%;
      page-break-after: always;
    }
    .page:last-child {
      page-break-after: auto;
    }
    .banner {
      background: #dc2626;
      color: #ffffff;
      text-align: center;
      font-size: 20px;
      font-weight: 800;
      padding: 10px 16px;
      border-radius: 6px;
      margin-bottom: 14px;
      letter-spacing: 0.3px;
    }
    .page-num {
      text-align: center;
      font-size: 12px;
      color: #4b5563;
      margin-bottom: 10px;
    }
    .meta-grid {
      display: grid;
      grid-template-columns: 145px 1fr;
      row-gap: 4px;
      margin-bottom: 12px;
    }
    .parties-grid {
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: 20px;
      border-top: 1px solid #d1d5db;
      border-bottom: 1px solid #d1d5db;
      padding: 10px 0;
      margin-bottom: 12px;
    }
    .party-title {
      font-weight: 800;
      font-size: 14.5px;
      text-align: center;
      margin-bottom: 6px;
    }
    .party-row {
      margin-bottom: 4px;
    }
    .prop-grid {
      display: grid;
      grid-template-columns: 1.15fr 0.85fr;
      gap: 14px;
      border-bottom: 1.5px solid #111827;
      padding-bottom: 10px;
      margin-bottom: 12px;
    }
    .prop-row {
      display: grid;
      grid-template-columns: 108px 1fr;
      gap: 4px;
      margin-bottom: 6px;
    }
    .prop-row-right {
      display: grid;
      grid-template-columns: 152px 1fr;
      gap: 6px;
      margin-bottom: 6px;
    }
    .label { font-weight: 700; }
    .clause {
      margin-bottom: 6px;
      text-align: justify;
      text-indent: 28px;
    }
    .sub-clause {
      margin-bottom: 5px;
      padding-left: 28px;
      text-align: justify;
    }
    .sig-section {
      margin-top: 14px;
      border-top: 2px solid #111827;
      padding-top: 10px;
    }
    .sig-grid {
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: 28px;
      text-align: center;
      margin-top: 6px;
    }
    .sig-line {
      border-bottom: 1px dotted #4b5563;
      width: 210px;
      margin: 4px auto 6px;
    }
    @media print {
      body { -webkit-print-color-adjust: exact; print-color-adjust: exact; }
    }
  </style>
</head>
<body>

  <!-- PAGE 1 -->
  <div class="page">
    <div style="display:flex; align-items:center; justify-content:space-between; gap:12px; border-bottom:2px solid #b48a3e; padding-bottom:10px; margin-bottom:12px;">
      <img src="/logo.png" alt="Lad Sawai Vintage Market" style="width:68px; height:68px; object-fit:contain; flex-shrink:0;" />
      <div style="flex:1; text-align:center;">
        <div style="font-size:18px; font-weight:800; color:#111827; letter-spacing:0.2px;">สัญญาเช่าห้องตลาดนัดลาดสวายวินเทจ</div>
      </div>
      <div style="width:68px; flex-shrink:0;"></div>
    </div>

    <div style="text-align:right; font-size:12.5px; line-height:1.5; margin-bottom:10px;">
      <div><span class="label">เลขที่สัญญา :</span> <strong>${contract.contract_no || '-'}</strong></div>
      <div><span class="label">สัญญานี้จัดทำขึ้นที่ :</span> เลขที่ 52/34 หมู่ที่ 5 ตำบลลาดสวาย อำเภอลำลูกกา จังหวัดปทุมธานี 12150</div>
      <div><span class="label">วันที่ :</span> ${madeDate}</div>
    </div>

    <div class="parties-grid">
      <div>
        <div class="party-title">ผู้ให้เช่า (Lessor)</div>
        <div class="party-row">
          <span class="label">ชื่อ (Name) :</span> บริษัท เดอะเบสพัฒนาธุรกิจ จำกัด<br/>
          โดย นางสาวปณตพร ขอจุลซ้วน กรรมการผู้มีอำนาจ
        </div>
        <div class="party-row"><span class="label">ที่อยู่ (Address) :</span> 91/306 หมู่ที่ 4 ตำบลบึงคำพร้อย อำเภอลำลูกกา จังหวัดปทุมธานี 12150</div>
        <div class="party-row"><span class="label">โทร. (Tel.) :</span> 0920814992</div>
        <div class="party-row"><span class="label">อีเมล์ (Email) :</span> -</div>
      </div>
      <div>
        <div class="party-title">ผู้เช่า (Tenant)</div>
        <div class="party-row"><span class="label">ชื่อ (Name) :</span> ${tenantName}</div>
        <div class="party-row"><span class="label">ที่อยู่ (Address) :</span> ${tenantAddress}</div>
        <div class="party-row"><span class="label">โทร. (Tel.) :</span> ${tenantPhone}</div>
        <div class="party-row"><span class="label">อีเมล์ (Email) :</span> ${tenantEmail || '-'}</div>
      </div>
    </div>

    <div class="prop-grid">
      <div>
        <div class="prop-row">
          <div class="label">ทรัพย์สินที่ให้เช่า :<br/><span style="font-weight:400; font-size:11.5px;">(Rental property)</span></div>
          <div>เลขที่ <strong>52/34 ${roomNo}</strong> หมู่ที่ 5 ถนนสวนเกษตร ตำบลลาดสวาย อำเภอลำลูกกา จังหวัดปทุมธานี 12150</div>
        </div>
        <div class="prop-row">
          <div class="label">ระยะเวลาเช่า :<br/><span style="font-weight:400; font-size:11.5px;">(Term)</span></div>
          <div>ตั้งแต่วันที่ ${startDate} ถึง ${endDate}</div>
        </div>
        <div class="prop-row">
          <div class="label">ประเภทสินค้า :<br/><span style="font-weight:400; font-size:11.5px;">(Product)</span></div>
          <div>${businessType || '-'}</div>
        </div>
        <div class="prop-row">
          <div class="label">สาธารณูปโภค :<br/><span style="font-weight:400; font-size:11.5px;">(Utilities)</span></div>
          <div>
            เลขมิเตอร์ไฟฟ้า : ${initElec !== '' ? initElec : '-'}<br/>
            เลขมิเตอร์น้ำประปา : ${initWater !== '' ? initWater : '-'}
          </div>
        </div>
      </div>
      <div>
        <div class="prop-row-right">
          <div class="label" style="white-space:nowrap;">ค่าเช่าต่อเดือน :<br/><span style="font-weight:400; font-size:11.5px;">(Rent of Month)</span></div>
          <div style="font-weight:800; font-size:15px;">${rentAmount} บาท</div>
        </div>
        <div class="prop-row-right">
          <div class="label" style="white-space:nowrap;">เงินประกันสัญญา :<br/><span style="font-weight:400; font-size:11.5px;">(Contract deposit)</span></div>
          <div style="font-weight:700;">${contractDeposit} บาท</div>
        </div>
        <div class="prop-row-right">
          <div class="label" style="white-space:nowrap;">เงินประกันความเสียหาย :<br/><span style="font-weight:400; font-size:11.5px;">(Damage deposit)</span></div>
          <div style="font-weight:700;">${damageDeposit} บาท</div>
        </div>
      </div>
    </div>

    <div style="text-align:center; font-weight:700; margin-bottom:10px;">
      คู่สัญญาทั้งสองฝ่ายตกลงทำสัญญากันไว้โดยมีรายละเอียด และเงื่อนไขตามข้อความดังต่อไปนี้
    </div>

    <div class="clause">
      <strong>ข้อ 1</strong> ผู้ให้เช่าตกลงให้เช่าทรัพย์สินที่ให้เช่า และผู้เช่าตกลงรับเช่าทรัพย์สินที่ให้เช่าตามที่ระบุไว้ในสัญญาฉบับนี้
    </div>

    <div class="clause">
      <strong>ข้อ 2</strong> วัตถุประสงค์ของการเช่าทรัพย์สินที่ให้เช่าเพื่อใช้สำหรับขายสินค้า ประเภทสินค้าที่ระบุไว้ในสัญญาฉบับนี้ ในพื้นที่ตลาดนัดลาดสวายวินเทจ
    </div>

    <div class="clause">
      <strong>ข้อ 3</strong> ผู้เช่าตกลงที่จะชำระค่าเช่าทรัพย์สินที่ให้เช่าเป็นรายเดือนให้กับผู้ให้เช่า ภายในวันที่ 5 ของทุกเดือน โดยผู้เช่าจะต้องนำค่าเช่าทรัพย์สินที่ให้เช่าไปชำระแก่ผู้ให้เช่า ณ สำนักงานตลาดนัดลาดสวายวินเทจ หรือ โอนเงินค่าเช่าทรัพย์สินที่ให้เช่าเข้าบัญชีชื่อบัญชี <strong>บริษัทเดอะเบสพัฒนาและธุรกิจ</strong> เลขที่บัญชี <strong>204-1-25235-1</strong> ประเภทบัญชี <strong>ออมทรัพย์</strong> หากผู้เช่าผิดนัดชำระค่าเช่าทรัพย์สินที่ให้เช่า ผู้เช่าจำต้องชำระค่าปรับในอัตราวันละ 100 บาท ให้กับผู้ให้เช่า
    </div>
  </div>

  <!-- PAGE 2 -->
  <div class="page">
    <div class="page-num">- 2 -</div>

    <div class="clause">
      <strong>ข้อ 4</strong> ผู้เช่าตกลงมอบ “เงินประกัน” ไว้กับผู้ให้เช่าเมื่อมีการลงนามในสัญญานี้ เพื่อเป็นการประกันความเสี่ยงในการปฏิบัติตามสัญญาเช่า ห้องตลาดนัดลาดสวายวินเทจ และเพื่อชดเชยความเสียหายใด ๆ ที่อาจเกิดขึ้นกับทรัพย์สินที่ให้เช่านอกเหนือจากการสึกหรอตามปกติ ผู้ให้เช่าจะคืนให้ผู้เช่าเมื่อสัญญาสิ้นสุดลง โดยหักค่าเสียหายใด ๆ อันเกิดขึ้นแก่ทรัพย์สินที่ให้เช่าออก และภายหลังค่าเช่าทรัพย์สินที่ให้เช่าล่วงหน้า ไม่เพียงพอในการชำระหนี้อันเกิดจากผู้เช่าเอง ผู้ให้เช่ามีสิทธิเรียกร้องส่วนที่ขาดจากผู้เช่า
    </div>

    <div class="clause">
      <strong>ข้อ 5</strong> ผู้เช่าตกลงจะปฏิบัติตามเงื่อนไขดังต่อไปนี้
    </div>

    <div class="sub-clause">5.1 ผู้เช่าตกลงจะเป็นผู้ชำระค่าสาธารณูปโภคเองทั้งหมด และเก็บรักษาใบเสร็จไว้เป็นประจำทุกเดือน</div>
    <div class="sub-clause">5.2 ผู้เช่าไม่สามารถดัดแปลงทรัพย์สินที่ให้เช่า หรือก่อสร้างเพิ่มเติมทรัพย์สินที่ให้เช่าได้ จนกว่าผู้เช่าจะเสนอแบบแปลน รายละเอียด รายการต่าง ๆ ให้ผู้ให้เช่าพิจารณา และได้รับอนุญาตเป็นลายลักษณ์อักษรจากผู้ให้เช่าเสียก่อน</div>
    <div class="sub-clause">5.3 บรรดาสิ่งที่ผู้เช่ากระทำการใด ๆ ตาม 5.2 ผู้เช่าจะรื้อถอนไปมิได้ เว้นแต่จะได้รับอนุญาตเป็นลายลักษณ์อักษรจากผู้ให้เช่าเสียก่อน</div>
    <div class="sub-clause">5.4 ผู้เช่ายินยอมให้ผู้ให้เช่าหรือตัวแทนผู้ให้เช่า ตรวจดูทรัพย์สินที่ให้เช่าได้เป็นครั้งคราวตามความเหมาะสม หรือทุก ๆ สองเดือน</div>
    <div class="sub-clause">5.5 หากผู้เช่าจะทำประกันภัยทรัพย์สินที่ให้เช่า ผู้เช่าต้องได้รับความยินยอมเป็นลายลักษณ์อักษรจากผู้ให้เช่าจึงจะทำได้</div>
    <div class="sub-clause">5.6 ผู้เช่าต้องสงวนรักษาทรัพย์สินที่ให้เช่าอย่างวิญญูชน รวมถึงส่วนประกอบรวมทั้งอุปกรณ์ทั้งหลาย เครื่องตกแต่งภายใน และสภาพแวดล้อมโดยรอบทรัพย์สินที่ให้เช่า ให้อยู่ในสภาพอันบำรุงรักษาอย่างดีตามสมควรแก่สภาพสิ่งของนั้น ๆ และจะบำรุงรักษาซ่อมแซมเล็กน้อยตามความจำเป็น เพื่อเป็นการสงวนรักษาทรัพย์สินที่ให้เช่านั้นด้วย</div>
    <div class="sub-clause">5.7 ห้ามผู้เช่านำทรัพย์สินที่ให้เช่าไปให้ผู้อื่นเช่าช่วง รวมทั้งห้ามบุคคลอื่นใดที่มิใช่บุคคลในครอบครัวของผู้เช่า อาศัยหรือใช้ประโยชน์อื่นใดในทรัพย์สินที่ให้เช่า</div>
    <div class="sub-clause">5.8 ผู้เช่าจะไม่โอนสิทธิการเช่าทรัพย์สินที่ให้เช่าของผู้เช่าที่มีอยู่เหนือทรัพย์สินที่ให้เช่า ไม่ว่าทั้งหมดหรือบางส่วนให้แก่บุคคลอื่น</div>
    <div class="sub-clause">5.9 ผู้เช่าจะต้องไม่กระทำการอย่างหนึ่งอย่างใดอันเป็นการก่อความเดือดร้อนรำคาญแก่ผู้อื่นหรือเป็นอันตรายแก่บุคคลหรือทรัพย์สินที่ให้เช่าข้างเคียงหรือทรัพย์สินของผู้หนึ่งผู้ใดในบริเวณโดยรอบทรัพย์สินที่ให้เช่า</div>
    <div class="sub-clause">5.10 ห้ามผู้เช่ากระทำการใด ๆ ที่ผิดกฎหมายในทรัพย์สินที่ให้เช่า รวมถึงบริเวณพื้นที่โดยรอบทรัพย์สินที่ให้เช่า หากผู้เช่าฝ่าฝืน ผู้ให้เช่าไม่มีส่วนเกี่ยวข้องใด ๆ ที่ผู้เช่ากระทำในการนั้น</div>
    <div class="sub-clause">5.11 ผู้เช่าต้องรับผิดชอบในบรรดาความเสียหาย หรือบุบสลายใด ๆ ต่อทรัพย์สินที่ให้เช่าอันเกิดจากผู้เช่า หรือบุคคลที่อยู่ภายใต้การกำกับ ดูแล ปกครองของผู้เช่าตามมูลค่าจริง</div>
  </div>

  <!-- PAGE 3 -->
  <div class="page">
    <div class="page-num">- 3 -</div>

    <div class="clause">
      <strong>ข้อ 6</strong> ผู้ให้เช่าตกลงจะปฏิบัติตามเงื่อนไขดังต่อไปนี้
    </div>
    <div class="sub-clause">6.1 ผู้ให้เช่าจะซ่อมแซมทรัพย์สินที่ให้เช่าตามหน้าที่ของผู้ให้เช่า เว้นแต่การซ่อมแซมเล็กน้อยเพื่อสงวนรักษาทรัพย์สินอันเป็นหน้าที่ของผู้เช่า</div>
    <div class="sub-clause">6.2 เมื่อผู้เช่าปฏิบัติตามระยะเวลาที่กำหนดในสัญญาเช่าห้องตลาดนัดลาดสวายวินเทจแล้ว และผู้เช่าไม่ประสงค์เช่าทรัพย์สินที่ให้เช่าต่อ ผู้ให้เช่าจะคืนเงินประกันความเสียหายต่อทรัพย์สินที่ให้เช่าเต็มจำนวนก็ต่อเมื่อตรวจสอบแล้วพบว่าทรัพย์สินที่ให้เช่าไม่มีความเสียหาย หรือบุบสลาย หรือค้างชำระค่าสาธารณูปโภค</div>

    <div class="clause">
      <strong>ข้อ 7</strong> ถ้าผู้ไม่ปฏิบัติตามสัญญาเช่าห้องตลาดนัดลาดสวายวินเทจไม่ว่าด้วยเหตุอันใด ผู้ให้เช่ามีสิทธิบอกเลิกสัญญาเช่าห้องตลาดนัดลาดสวายวินเทจได้ทันที นอกจากนี้ถ้าผู้เช่าถูกศาลสั่งยึดทรัพย์ ให้ถือว่าสัญญานี้เป็นอันสิ้นสุดลงทันที โดยผู้ให้เช่าไม่ต้องบอกเลิกสัญญา
    </div>

    <div class="clause">
      <strong>ข้อ 8</strong> กรณีผู้เช่าผิดนัดชำระค่าเช่าทรัพย์สินที่ให้เช่าตามข้อ 3 ติดต่อกันจำนวน 2 เดือน ให้ถือว่าสัญญาเช่าห้องตลาดนัดลาดสวายวินเทจเป็นอันระงับโดยทันที โดยที่ผู้ให้เช่าไม่จำต้องบอกเลิกสัญญา และผู้ให้เช่ามีสิทธิริบค่าเช่าทรัพย์สินที่ให้เช่าล่วงหน้าที่ผู้เช่ามอบให้ผู้ให้เช่าไว้ตามข้อ 4 มาชำระค่าเช่าทรัพย์สินที่ให้เช่า และผู้ให้เช่ามีสิทธิเรียกร้อง ทวงถามให้ผู้เช่าชำระค่าเสียหายอันเกิดจากผู้เช่าผิดนัดชำระหนี้
    </div>

    <div class="clause">
      <strong>ข้อ 9</strong> เมื่อสัญญาเช่าระงับตามข้อ 8 ผู้ให้เช่ามีสิทธิเข้าครอบครองทรัพย์สินที่ให้เช่า และขนย้ายทรัพย์สินที่อยู่ภายในทรัพย์สินที่ให้เช่าทั้งหมดออกจากทรัพย์สินที่ให้เช่า รวมทั้งปิดกั้นผู้เช่าใช้ประโยชน์ทรัพย์สินที่ให้เช่าหรือเข้าไปในทรัพย์สินที่ให้เช่า โดยผู้เช่าเป็นผู้รับผิดชอบค่าใช้จ่าย และความเสียหายอันเกิดจากการกระทำดังกล่าว
    </div>

    <div class="clause">
      <strong>ข้อ 10</strong> ห้ามผู้เช่านำสัตว์เลี้ยงมาเลี้ยงในบริเวณพื้นที่ทรัพย์สินที่ให้เช่า รวมถึงบริเวณโดยรอบ
    </div>

    <div class="clause">
      <strong>ข้อ 11</strong> ในวันลงนามในสัญญาเช่าห้องตลาดนัดลาดสวายวินเทจฉบับนี้ ผู้เช่าได้ตรวจตราทรัพย์สินที่ให้เช่าและสาธารณูปโภคแล้ว เห็นว่ามีสภาพดี และปกติดีทุกประการ เลขมิเตอร์ตรงตามที่ระบุไว้ในสัญญาเช่าห้องตลาดนัดลาดสวายวินเทจฉบับนี้ และผู้ให้เช่าได้ส่งมอบทรัพย์สินที่ให้เช่าให้แก่ผู้เช่าแล้ว
    </div>

    <div class="clause">
      <strong>ข้อ 12</strong> ถ้าผู้เช่าอยู่ไม่ครบระยะเวลาเช่าตามสัญญาเช่าห้องตลาดนัดลาดสวายวินเทจ ผู้เช่าอาจจะไม่ได้รับเงินค่าเช่าล่วงหน้าคืนจากผู้ให้เช่า
    </div>

    <div style="text-align:center; margin-top:16px;">
      สัญญานี้ทำขึ้นสองฉบับ มีข้อความตรงกัน คู่สัญญาทั้งสองฝ่ายได้อ่านและเข้าใจข้อความในสัญญานี้โดยตลอดแล้ว<br/>
      จึงลงลายมือชื่อไว้เป็นหลักฐานต่อหน้าพยานเป็นสำคัญ และยึดถือไว้ฝ่ายละฉบับ
    </div>

    <div class="sig-section">
      <div style="text-align:center; margin-bottom:6px;">
        <img src="/company-logo.jpg" alt="The Best Development and Business Co., Ltd." style="height:50px; width:auto; object-fit:contain; display:inline-block;" />
      </div>
      <div class="sig-grid">
        <div>
          ${lessorSigImg}
          <div class="sig-line"></div>
          <div>(นางสาวปณตพร ขอจุลซ้วน)</div>
          <div class="label">ผู้ให้เช่า</div>
          ${contract.lessor_signed_at ? `<div style="font-size:10.5px; color:#6b7280; margin-top:1px;">ลงนาม: ${formatThaiFullDate(contract.lessor_signed_at)}</div>` : ''}
        </div>
        <div>
          ${tenantSigImg}
          <div class="sig-line"></div>
          <div>(${tenantName})</div>
          <div class="label">ผู้เช่า</div>
          ${contract.tenant_signed_at ? `<div style="font-size:10.5px; color:#6b7280; margin-top:1px;">ลงนาม: ${formatThaiFullDate(contract.tenant_signed_at)}</div>` : ''}
        </div>
      </div>

      <div class="sig-grid" style="margin-top:10px;">
        <div>
          ${witness1SigImg}
          <div class="sig-line"></div>
          <div>(${contract.witness1_name || '.....................................................'})</div>
          <div class="label">พยาน</div>
          ${contract.witness1_signed_at ? `<div style="font-size:11px; color:#6b7280; margin-top:2px;">ลงนาม: ${formatThaiFullDate(contract.witness1_signed_at)}</div>` : ''}
        </div>
        <div>
          ${witness2SigImg}
          <div class="sig-line"></div>
          <div>(${contract.witness2_name || '.....................................................'})</div>
          <div class="label">พยาน</div>
          ${contract.witness2_signed_at ? `<div style="font-size:11px; color:#6b7280; margin-top:2px;">ลงนาม: ${formatThaiFullDate(contract.witness2_signed_at)}</div>` : ''}
        </div>
      </div>
    </div>
  </div>

</body>
</html>`;
}

export function printRoomContractA4(contract) {
  const html = generateRoomContractHTML(contract);
  const printWin = window.open('', '_blank', 'width=900,height=1100');
  if (!printWin) {
    alert('กรุณาอนุญาต Pop-up เพื่อพิมพ์เอกสารสัญญาครับ');
    return;
  }
  printWin.document.open();
  printWin.document.write(html);
  printWin.document.close();
  printWin.onload = () => {
    setTimeout(() => {
      printWin.focus();
      printWin.print();
    }, 350);
  };
}
