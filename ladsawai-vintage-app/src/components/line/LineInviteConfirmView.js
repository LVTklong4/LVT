'use client';

import React, { useState } from 'react';
import {
  ShieldCheck,
  CheckCircle2,
  AlertCircle,
  ChevronDown,
  ChevronUp,
  Store,
  Home,
  Package,
  Loader2,
  Clock
} from 'lucide-react';

function fmtBaht(val) {
  const num = Math.round(Number(val || 0) * 100) / 100;
  const hasFrac = Math.abs(num % 1) > 0.0001;
  return num.toLocaleString('th-TH', {
    minimumFractionDigits: hasFrac ? 2 : 0,
    maximumFractionDigits: hasFrac ? 2 : 0
  });
}

function formatDayStallsLine(dayStalls, fallbackStalls) {
  if (!Array.isArray(dayStalls) || dayStalls.length === 0) {
    return `ล็อค ${fallbackStalls || '-'}`;
  }
  return dayStalls.map(d => `${d.shortLabel} ${d.stallsText}`).join('  |  ');
}

export default function LineInviteConfirmView({
  inviteData,
  errorMsg,
  confirming,
  onConfirm,
  onClose
}) {
  const [pdpaAccepted, setPdpaAccepted] = useState(false);
  const [showFullPdpa, setShowFullPdpa] = useState(false);

  if (!inviteData) {
    return (
      <div className="lvt-vintage-page flex items-center justify-center p-4">
        <div className="lvt-ticket-card w-full max-w-md flex flex-col text-[#2A190E] overflow-hidden">
          <div className="bg-gradient-to-b from-[#3A2214] to-[#28160C] text-[#FAF3E3] px-5 py-4 flex items-center gap-3 border-b-[3px] border-[#C89B4B]">
            <img src="/logo.png" alt="ตลาดนัดลาดสวายวินเทจ" className="w-11 h-11 rounded-full border-2 border-[#C89B4B] bg-[#0B1520] object-contain p-0.5 shrink-0" />
            <div>
              <h1 className="font-bold text-base leading-tight text-white">ตลาดนัดลาดสวายวินเทจ</h1>
              <p className="text-xs text-[#F7E3B5] font-medium">ยืนยันตัวตนสมาชิกผ่าน LINE</p>
            </div>
          </div>
          <div className="p-6 flex flex-col items-center text-center gap-3">
            <div className="w-14 h-14 rounded-full bg-[#FCECE9] border border-[#B93824]/30 flex items-center justify-center text-[#B93824]">
              <AlertCircle className="w-7 h-7" />
            </div>
            <h2 className="text-base font-bold text-[#2A190E]">ไม่สามารถเปิดใช้งานลิงก์นี้ได้</h2>
            <p className="text-sm text-[#6B5747] leading-relaxed">
              {errorMsg || 'ลิงก์ยืนยันตัวตนอาจหมดอายุหรือถูกใช้งานไปแล้ว กรุณาแจ้งเจ้าหน้าที่ตลาดเพื่อออกลิงก์ใหม่ครับ'}
            </p>
            <button
              type="button"
              onClick={onClose}
              className="mt-2 w-full min-h-[46px] py-3 rounded-xl bg-[#3A2214] text-[#FAF3E3] font-bold text-sm cursor-pointer"
            >
              ปิดหน้าต่าง
            </button>
          </div>
        </div>
      </div>
    );
  }

  const { invite, profile, portfolio } = inviteData;
  const monthly = portfolio?.monthly || [];
  const rooms = portfolio?.rooms || [];
  const storage = portfolio?.storage || [];

  const expiresDate = invite?.expiresAt ? new Date(invite.expiresAt) : null;
  const expiresTimeStr = expiresDate && !isNaN(expiresDate.getTime())
    ? expiresDate.toLocaleTimeString('th-TH', { hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Bangkok' })
    : '';

  return (
    <div className="lvt-vintage-page pb-8">
      <div className="lvt-app-shell">
        {/* Vintage Header */}
        <header className="bg-gradient-to-b from-[#3A2214] to-[#28160C] text-[#FAF3E3] px-4 py-4 border-b-[3px] border-[#C89B4B] shadow-md">
          <div className="flex items-center gap-3">
            <img
              src="/logo.png"
              alt="ตลาดนัดลาดสวายวินเทจ"
              className="w-12 h-12 rounded-full border-2 border-[#C89B4B] bg-[#0B1520] object-contain p-0.5 shrink-0"
            />
            <div className="min-w-0">
              <div className="text-xs font-semibold text-[#F7E3B5]">ตลาดนัดลาดสวายวินเทจ</div>
              <h1 className="text-base font-bold text-white leading-snug">ยืนยันข้อมูลและเปิดใช้งานสมาชิก LINE</h1>
              {expiresTimeStr && (
                <div className="text-[11px] text-[#E3D3BA] flex items-center gap-1 mt-0.5">
                  <Clock className="w-3 h-3 shrink-0" />
                  <span>ลิงก์ใช้ครั้งเดียว หมดอายุเวลา {expiresTimeStr} น.</span>
                </div>
              )}
            </div>
          </div>
        </header>

        <main className="p-3.5 flex flex-col gap-3.5">
          {/* Owner LINE Warning Banner */}
          <div className="bg-[#F7E3B5] border border-[#8A5A2B] rounded-xl p-3 flex items-center gap-2.5 text-[#4D3012]">
            {profile?.pictureUrl ? (
              <img src={profile.pictureUrl} alt="" className="w-10 h-10 rounded-full border-2 border-[#8A5A2B] object-cover shrink-0" />
            ) : (
              <div className="w-10 h-10 rounded-full bg-[#3A2214] text-[#F7E3B5] font-bold flex items-center justify-center shrink-0">
                {(profile?.displayName || 'L').slice(0, 1)}
              </div>
            )}
            <div className="text-xs leading-relaxed min-w-0">
              <div className="font-bold text-[#2A190E] truncate">
                บัญชี LINE ที่กำลังผูก: {profile?.displayName || 'ผู้ใช้ LINE'}
              </div>
              <div className="font-medium">
                กรุณากดยืนยันจากเครื่องและ LINE ของเจ้าของล็อคเท่านั้น (หากไม่ใช่ กรุณาปิดหน้านี้)
              </div>
            </div>
          </div>

          {/* Customer Identity & Contracts Verification Card */}
          <section className="lvt-ticket-card overflow-hidden">
            <div className="px-4 py-3 bg-[#FAF4E8] border-b border-[#DDD0B8]">
              <div className="text-[11px] font-bold text-[#6B5747]">ข้อมูลผู้ค้า / ผู้เช่าในระบบตลาด</div>
              <div className="text-lg font-bold text-[#2A190E] mt-0.5">{invite.customerName}</div>
              <div className="text-xs font-semibold text-[#6B5747] tabular-nums">เบอร์โทรศัพท์: {invite.phone}</div>
            </div>

            <div className="p-3.5 flex flex-col gap-3">
              {/* Monthly Bookings — Full Invoice-Style Breakdown for Verification */}
              {monthly.length > 0 && (
                <div className="flex flex-col gap-3">
                  <div className="text-xs font-bold text-[#3A2214] flex items-center gap-1.5">
                    <Store className="w-4 h-4 text-[#8A5A2B]" />
                    <span>รายการเช่าล็อครายเดือน ({monthly.length} รายการ)</span>
                  </div>
                  {monthly.map((m) => {
                    const inv = m.invoiceDetail;
                    const dayLines = inv?.dayLines || [];
                    return (
                      <div key={m.id} className="bg-[#FFFDF7] border-[1.5px] border-[#D8C9B0] rounded-xl overflow-hidden shadow-2xs">
                        {/* Top Meta Box (Invoice Style) */}
                        <div className="m-3 mb-2 p-2.5 rounded-xl bg-[#FAF4E8] border border-[#DDD0B8] flex flex-col gap-1.5 text-xs">
                          <div className="flex items-center justify-between gap-2 pb-1.5 border-b border-[#E7DACB]">
                            <span className="text-[#6B5747] font-semibold">ระหว่างวันที่</span>
                            <span className="font-extrabold text-[#5C3813]">
                              {inv?.dateRangeLabel || m.bookingMonth}
                            </span>
                          </div>
                          <div>
                            <div className="text-[11px] text-[#6B5747] font-semibold">ผู้จอง / สินค้า</div>
                            <div className="font-extrabold text-[#2A190E] text-[13px] mt-0.5">
                              {m.bookerName || invite.customerName} / {m.product || '-'}
                            </div>
                          </div>
                        </div>

                        {/* Line Items Table */}
                        <div className="px-3 pb-3 flex flex-col gap-2">
                          <div className="flex items-center justify-between text-[11px] font-bold text-[#6B5747] pb-1 border-b border-[#8A5A2B]/40">
                            <span>รายการ (รายละเอียด)</span>
                            <span>จำนวนเงิน</span>
                          </div>

                          {inv?.totalNadsCount > 0 && (
                            <div className="text-[11px] font-bold text-[#8C7866]">
                              จำนวนทั้งหมด {inv.totalNadsCount} นัด
                            </div>
                          )}

                          {dayLines.length > 0 ? (
                            <div className="divide-y divide-[#EFE6D5]">
                              {dayLines.map((dl) => (
                                <div key={dl.dayNum} className="py-1.5 flex items-start justify-between gap-2">
                                  <div className="min-w-0">
                                    <div className="text-xs font-extrabold text-[#2A190E] leading-snug">
                                      {dl.dayLabel}
                                    </div>
                                    <div className="text-[11px] font-semibold text-[#8C7866] mt-0.5">
                                      {dl.calcLabel}
                                    </div>
                                  </div>
                                  <span className="text-xs font-extrabold text-[#2A190E] tabular-nums shrink-0">
                                    {fmtBaht(dl.amount)} บ.
                                  </span>
                                </div>
                              ))}
                            </div>
                          ) : (
                            <div className="py-1 text-xs font-bold text-[#2A190E]">
                              {formatDayStallsLine(m.dayStalls, m.stalls)}
                            </div>
                          )}

                          {inv?.elecLine && (
                            <div className="px-2.5 py-2 rounded-lg bg-[#FFFBEB] border border-[#F59E0B]/50 flex items-center justify-between gap-2 text-xs">
                              <span className="font-bold text-[#78350F]">⚡ {inv.elecLine.label}</span>
                              <span className="font-extrabold text-[#78350F] tabular-nums shrink-0">
                                {fmtBaht(inv.elecLine.amount)} บ.
                              </span>
                            </div>
                          )}

                          {inv?.storageFee > 0 && (
                            <div className="px-2.5 py-2 rounded-lg bg-[#FFF7ED] border border-[#FED7AA] flex items-center justify-between gap-2 text-xs">
                              <span className="font-bold text-[#9A3412]">📦 ค่าฝากของ</span>
                              <span className="font-extrabold text-[#9A3412] tabular-nums shrink-0">
                                {fmtBaht(inv.storageFee)} บ.
                              </span>
                            </div>
                          )}

                          {/* Summary Totals */}
                          <div className="mt-1 pt-2 border-t border-dashed border-[#C7B293] flex flex-col gap-1 text-xs">
                            <div className="flex items-center justify-between">
                              <span className="font-bold text-[#6B5747]">ยอดรวมทั้งสิ้น</span>
                              <span className="font-black text-[#3A2214] text-sm tabular-nums">{fmtBaht(m.totalPrice)} บ.</span>
                            </div>
                            <div className="flex items-center justify-between">
                              <span className="font-bold text-[#6B5747]">ชำระแล้ว</span>
                              <span className="font-extrabold text-[#1D5C3B] tabular-nums">{fmtBaht(m.paidAmount)} บ.</span>
                            </div>
                            <div className="flex items-center justify-between pt-1.5 mt-0.5 border-t border-dashed border-[#4A3222]/50">
                              <span className="font-extrabold text-[#2A190E]">ยอดค้างชำระสุทธิ</span>
                              <span className={`font-black text-sm tabular-nums ${m.remaining > 0 ? 'text-[#B93824]' : 'text-[#1D5C3B]'}`}>
                                {m.remaining > 0 ? `${fmtBaht(m.remaining)} บ.` : 'ชำระครบแล้ว'}
                              </span>
                            </div>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}

              {/* Room Contracts */}
              {rooms.length > 0 && (
                <div className="flex flex-col gap-1.5">
                  <div className="text-xs font-bold text-[#4C1D95] flex items-center gap-1.5">
                    <Home className="w-4 h-4" />
                    <span>สัญญาห้องเช่า ({rooms.length} ห้อง)</span>
                  </div>
                  {rooms.map((rm) => (
                    <div key={rm.contractId} className="bg-[#F5F3FF] border border-[#DDD6FE] rounded-xl p-2.5 flex items-center justify-between text-xs">
                      <span className="font-bold text-[#4C1D95]">ห้อง {rm.roomNo}</span>
                      <span className="font-semibold text-[#5B21B6] tabular-nums">ค่าเช่า {fmtBaht(rm.rentAmount)} บ./เดือน</span>
                    </div>
                  ))}
                </div>
              )}

              {/* Storage Items */}
              {storage.length > 0 && (
                <div className="flex flex-col gap-1.5">
                  <div className="text-xs font-bold text-[#9A3412] flex items-center gap-1.5">
                    <Package className="w-4 h-4" />
                    <span>บริการฝากของ ({storage.length} รายการ)</span>
                  </div>
                  {storage.map((st) => (
                    <div key={st.id} className="bg-[#FFF7ED] border border-[#FED7AA] rounded-xl p-2.5 flex items-center justify-between text-xs">
                      <span className="font-bold text-[#9A3412]">ล็อค {st.stallName}</span>
                      <span className="text-[#7C2D12]">ครบกำหนด {st.endDate || '-'}</span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </section>

          {/* Thailand PDPA Privacy Notice Card */}
          <section className="lvt-ticket-card p-4 flex flex-col gap-2.5">
            <div className="flex items-center gap-2 text-[#1D5C3B]">
              <ShieldCheck className="w-5 h-5 shrink-0" />
              <h2 className="text-sm font-bold text-[#2A190E]">
                ประกาศความเป็นส่วนตัว (PDPA) ตลาดนัดลาดสวายวินเทจ
              </h2>
            </div>

            <ul className="text-xs text-[#4A3B32] space-y-1.5 pl-4 list-disc leading-relaxed">
              <li>
                <strong>ข้อมูลที่จัดเก็บ:</strong> ชื่อผู้ค้า/ผู้เช่า, เบอร์โทรศัพท์, บัญชี LINE (User ID และชื่อโปรไฟล์), ข้อมูลล็อค/ห้องเช่า, รูปสลิปโอนเงิน และประวัติการชำระเงิน
              </li>
              <li>
                <strong>วัตถุประสงค์:</strong> เพื่อให้บริการการเช่าล็อครายเดือน ห้องเช่า และฝากของ ตรวจสอบยอดชำระ ออกใบแจ้งหนี้และใบเสร็จ แจ้งลาหยุดล่วงหน้า และดำเนินการต่อล็อค
              </li>
              <li>
                <strong>ระยะเวลาจัดเก็บ:</strong> รูปสลิปรายเดือน/ฝากของเก็บไม่เกิน 90 วัน, รูปสลิปห้องเช่าเก็บไม่เกิน 1 ปี และข้อมูลทางบัญชีเก็บตามระยะเวลาที่กฎหมายกำหนด
              </li>
              <li>
                <strong>สิทธิ์ของท่าน:</strong> ขอตรวจสอบ แก้ไข หรือขอปลดผูกบัญชี LINE ได้ทุกเมื่อที่สำนักงานตลาดนัดลาดสวายวินเทจ, LINE @ladsawaivintage หรือโทร. 097-969-7774, 097-969-7775
              </li>
            </ul>

            <button
              type="button"
              onClick={() => setShowFullPdpa(!showFullPdpa)}
              className="self-start text-xs font-bold text-[#8A5A2B] hover:underline flex items-center gap-1 cursor-pointer py-1"
            >
              {showFullPdpa ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
              <span>{showFullPdpa ? 'ซ่อนนโยบายฉบับเต็ม' : 'อ่านประกาศความเป็นส่วนตัว (PDPA) ฉบับเต็ม'}</span>
            </button>

            {showFullPdpa && (
              <div className="bg-[#FAF4E8] border border-[#DDD0B8] rounded-xl p-3 text-[11.5px] text-[#4A3B32] leading-relaxed space-y-2 max-h-56 overflow-y-auto">
                <p>
                  <strong>1. ผู้ควบคุมข้อมูลส่วนบุคคล:</strong> ตลาดนัดลาดสวายวินเทจ โดย บริษัท เดอะเบสพัฒนาและธุรกิจ จำกัด (เลขที่ 52/34 หมู่ 5 ตำบลลาดสวาย อำเภอลำลูกกา จังหวัดปทุมธานี 12150 • LINE @ladsawaivintage • โทร. 097-969-7774, 097-969-7775)
                </p>
                <p>
                  <strong>2. ฐานทางกฎหมายตาม พ.ร.บ. คุ้มครองข้อมูลส่วนบุคคล พ.ศ. 2562:</strong> ตลาดประมวลผลข้อมูลของท่านภายใต้ฐานการปฏิบัติตามข้อตกลงการเช่าพื้นที่/สัญญาเช่าห้อง ฐานการปฏิบัติตามกฎหมายด้านบัญชีและภาษี และฐานประโยชน์อันชอบธรรมในการป้องกันการทุจริตหรือสวมสิทธิ์บัญชี
                </p>
                <p>
                  <strong>3. การรักษาความมั่นคงปลอดภัย:</strong> ข้อมูลบัญชีและหลักฐานการโอนเงินถูกจัดเก็บในระบบคลาวด์ที่เข้ารหัสและจำกัดสิทธิ์เฉพาะเจ้าหน้าที่ตลาดที่ได้รับอนุญาตเท่านั้น ตลาดไม่นำข้อมูลของท่านไปจำหน่ายหรือเปิดเผยแก่บุคคลภายนอกที่ไม่เกี่ยวข้องกับการให้บริการ
                </p>
                <p>
                  <strong>4. สิทธิ์ของเจ้าของข้อมูล (มาตรา 30–36):</strong> ท่านมีสิทธิ์ขอเข้าถึง ขอรับสำเนา ขอแก้ไขข้อมูลให้ถูกต้อง ขอระงับการใช้ หรือขอลบ/ปลดผูกบัญชี LINE ได้โดยติดต่อสำนักงานตลาดนัดลาดสวายวินเทจ, LINE @ladsawaivintage หรือโทร. 097-969-7774, 097-969-7775 ทั้งนี้เมื่อท่านสิ้นสุดการเช่าพื้นที่และชำระยอดคงค้างครบถ้วนแล้ว ระบบจะปรับสิทธิ์เมนู LINE กลับเป็นบุคคลทั่วไปโดยอัตโนมัติ
                </p>
              </div>
            )}

            <label className="mt-1 p-3 rounded-xl bg-[#E9F4ED] border border-[#1D5C3B]/40 flex items-start gap-2.5 cursor-pointer select-none min-h-[48px]">
              <input
                type="checkbox"
                checked={pdpaAccepted}
                onChange={(e) => setPdpaAccepted(e.target.checked)}
                className="w-5 h-5 mt-0.5 accent-[#1D5C3B] shrink-0 cursor-pointer"
              />
              <span className="text-xs font-bold text-[#16442C] leading-relaxed">
                ข้าพเจ้ารับทราบประกาศความเป็นส่วนตัว (PDPA) ของตลาดนัดลาดสวายวินเทจ และยืนยันว่าข้อมูลการเช่าพื้นที่และบัญชี LINE ของข้าพเจ้าถูกต้อง
              </span>
            </label>

            {errorMsg && (
              <div className="bg-[#FCECE9] border border-[#B93824]/40 text-[#B93824] rounded-xl p-2.5 text-xs font-bold flex items-center gap-2">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{errorMsg}</span>
              </div>
            )}

            <button
              type="button"
              disabled={!pdpaAccepted || confirming}
              onClick={() => onConfirm(pdpaAccepted)}
              className="mt-1 w-full min-h-[50px] py-3.5 px-4 rounded-xl bg-gradient-to-b from-[#1D5C3B] to-[#16442C] hover:brightness-105 text-white font-bold text-sm shadow-md flex items-center justify-center gap-2 cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed transition-all"
            >
              {confirming ? (
                <>
                  <Loader2 className="w-5 h-5 animate-spin" />
                  <span>กำลังยืนยันและเปิดใช้งานเมนูสมาชิก...</span>
                </>
              ) : (
                <>
                  <CheckCircle2 className="w-5 h-5" />
                  <span>ยืนยันข้อมูลถูกต้อง &amp; เปิดใช้งานสมาชิก</span>
                </>
              )}
            </button>
          </section>
        </main>
      </div>
    </div>
  );
}
