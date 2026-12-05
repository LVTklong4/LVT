'use client';

import { useEffect, useRef, useState } from 'react';
import Image from 'next/image';
import { Clock3, CheckCircle2, MapPin, Info, Upload, ClipboardCheck, Store, Phone, RefreshCw } from 'lucide-react';

const HOLD_MS = 15 * 60 * 1000;
const FIX_MS = 10 * 60 * 1000;
const PRICES = { light: 10, fan: 10, appliance: 50 };
const STALLS = [
  { id: 'A01', type: 'อาหาร', price: 300 },
  { id: 'A02', type: 'อาหาร', price: 300 },
  { id: 'B01', type: 'ทั่วไป', price: 150 },
  { id: 'B02', type: 'ทั่วไป', price: 150 },
];
const LABELS = { reserved: 'รอชำระเงิน', reviewing: 'รอตรวจหลักฐาน', correction: 'รอแก้ไขหลักฐาน', hold: 'รอเจ้าหน้าที่จัดการ', approved: 'ชำระแล้ว', expired: 'หมดเวลาจอง', cancelled: 'ยกเลิกแล้ว' };
const ISSUES = {
  unreadable: { label: 'รูปผิด / อ่านไม่ชัด', fixable: true },
  short: { label: 'โอนขาด', fixable: true },
  over: { label: 'โอนเกิน', fixable: false },
  recipient: { label: 'บัญชีปลายทางไม่ตรง', fixable: false },
  duplicate: { label: 'สลิปซ้ำ / ต้องตรวจเพิ่มเติม', fixable: false },
  late: { label: 'โอนหลังหมดเวลาจอง', fixable: false },
};
const money = value => Number(value || 0).toLocaleString('th-TH', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const dateLabel = value => new Date(`${value}T12:00:00+07:00`).toLocaleDateString('th-TH', { day: 'numeric', month: 'long', year: 'numeric' });
const timeLabel = value => new Date(value).toLocaleTimeString('th-TH', { hour: '2-digit', minute: '2-digit', second: '2-digit', timeZone: 'Asia/Bangkok' });
const inputClass = 'w-full rounded-xl border border-stone-300 bg-white px-3 py-3 text-sm focus:outline-none focus:ring-2 focus:ring-amber-600';
const buttonClass = 'cursor-pointer rounded-xl bg-[#80431D] px-5 py-3 text-sm font-bold text-white hover:bg-[#613015] disabled:cursor-not-allowed disabled:opacity-40';
const secondaryClass = 'cursor-pointer rounded-xl border border-stone-300 bg-white px-4 py-3 text-sm font-bold hover:bg-stone-50 disabled:opacity-40';

function Field({ label, children }) {
  return <label className="block space-y-2 text-sm font-bold"><span>{label}</span>{children}</label>;
}

function Amounts({ booking }) {
  return <dl className="space-y-2 text-sm">
    {[
      ['ค่าเช่าล็อค', booking.rent],
      [`หลอดไฟ ${booking.light} หลอด × 10`, booking.light * PRICES.light],
      [`พัดลม ${booking.fan} เครื่อง × 10`, booking.fan * PRICES.fan],
      [`อุปกรณ์ไฟฟ้า ${booking.appliance} เครื่อง × 50`, booking.appliance * PRICES.appliance],
    ].map(([label, amount]) => <div key={label} className="flex justify-between gap-4"><dt className="text-stone-600">{label}</dt><dd>{money(amount)}</dd></div>)}
    <div className="flex justify-between border-t border-dashed border-stone-300 pt-3 text-lg font-bold"><dt>รวมทั้งหมด</dt><dd className="text-[#80431D]">{money(booking.total)} บาท</dd></div>
  </dl>;
}

export default function DailyBookingTest({ chatUrl, initialDate, initialNow }) {
  const [view, setView] = useState('customer');
  const [stall, setStall] = useState(STALLS[0]);
  const [form, setForm] = useState({ date: initialDate, name: '', product: '', phone: '', light: 0, fan: 0, appliance: 0, appliances: '' });
  const [booking, setBooking] = useState(null);
  const [now, setNow] = useState(initialNow);
  const [info, setInfo] = useState(false);
  const [accepted, setAccepted] = useState(false);
  const [pending, setPending] = useState(null);
  const [issue, setIssue] = useState('unreadable');
  const [note, setNote] = useState('');
  const [received, setReceived] = useState('');
  const [notice, setNotice] = useState('');
  const [confirm, setConfirm] = useState('');
  const urls = useRef([]);
  const bookingRef = useRef(null);
  const fileInput = useRef(null);
  const messageRef = useRef(null);
  const sending = useRef(false);

  useEffect(() => {
    const tick = () => {
      const time = Date.now();
      setNow(time);
      const current = bookingRef.current;
      if (current && ['reserved', 'correction'].includes(current.status) && time >= current.deadline) {
        const status = current.status === 'correction' ? 'hold' : 'expired';
        const next = { ...current, status, note: status === 'hold' ? 'หมดเวลาแก้ไข ต้องตรวจสอบก่อนคืนล็อค เพราะอาจมีเงินเข้ามาแล้ว' : 'ไม่มีหลักฐานภายในเวลาที่กำหนด', history: [...current.history, { time, text: status === 'hold' ? 'หมดเวลาแก้ไข · รอเจ้าหน้าที่จัดการ' : 'หมดเวลา 15 นาที · คืนล็อคว่าง' }] };
        bookingRef.current = next;
        setBooking(next);
      }
    };
    const interval = setInterval(tick, 1000);
    return () => { clearInterval(interval); urls.current.forEach(url => URL.revokeObjectURL(url)); };
  }, []);

  function save(next, text) {
    const value = { ...next, history: [...(next.history || []), { time: Date.now(), text }] };
    bookingRef.current = value;
    setBooking(value);
    setNotice('');
    return value;
  }

  const draft = {
    ...form, stall: stall.id, zone: stall.type, rent: stall.price,
    total: stall.price + form.light * PRICES.light + form.fan * PRICES.fan + form.appliance * PRICES.appliance,
  };
  const active = booking && !['expired', 'cancelled'].includes(booking.status);
  const countdown = booking ? Math.max(0, Math.ceil((booking.deadline - now) / 1000)) : 0;
  const timer = `${String(Math.floor(countdown / 60)).padStart(2, '0')}:${String(countdown % 60).padStart(2, '0')}`;
  const canSubmit = booking && ['reserved', 'correction'].includes(booking.status);
  const message = booking ? [
    '【ทดสอบเท่านั้น — ไม่มีการจองหรือรับเงินจริง】',
    `เลขจอง ${booking.id}`, `วันที่ ${dateLabel(booking.date)} · ล็อค ${booking.stall}`,
    `ผู้จอง ${booking.name} · สินค้า ${booking.product}`,
    `ยอดรวม ${money(booking.total)} บาท`,
    booking.status === 'approved' ? 'ผลทดลอง: อนุมัติแล้ว' : `ผลทดลอง: ${LABELS[booking.status]}`,
    booking.status !== 'approved' && booking.note ? `รายละเอียด: ${booking.note}` : '',
    booking.status === 'correction' ? `แก้ไขภายใน ${timeLabel(booking.deadline)} น.` : '',
  ].filter(Boolean).join('\n') : '';

  function reserve(event) {
    event.preventDefault();
    if (sending.current || active || !accepted) return;
    if (!form.name.trim() || !form.product.trim() || !/^0\d{8,9}$/.test(form.phone)) { setNotice('กรุณาระบุชื่อ สินค้า และเบอร์โทรให้ครบถ้วน'); return; }
    if (form.appliance > 0 && !form.appliances.trim()) { setNotice('กรุณาระบุชนิดอุปกรณ์ไฟฟ้า'); return; }
    sending.current = true;
    const time = Date.now();
    save({ ...draft, name: form.name.trim(), product: form.product.trim(), id: `DEMO-${time}`, status: 'reserved', deadline: time + HOLD_MS, slips: [], received: 0, fixCount: 0, history: [] }, 'ยืนยันจองทดสอบ · กันล็อค 15 นาที');
    setNow(time); setReceived(String(draft.total)); setAccepted(false); setPending(null); sending.current = false;
  }

  function chooseFile(event) {
    const file = event.target.files?.[0];
    if (!file) return;
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type) || file.size > 5 * 1024 * 1024) {
      setNotice('เลือกภาพ JPG, PNG หรือ WebP ขนาดไม่เกิน 5 MB');
      event.target.value = ''; return;
    }
    const url = URL.createObjectURL(file);
    urls.current.push(url);
    setPending({ name: file.name, url, demo: false }); setNotice('');
  }

  function submitSlip() {
    const current = bookingRef.current;
    if (!pending || !current || !['reserved', 'correction'].includes(current.status)) return;
    if (Date.now() >= current.deadline) { setNotice('หมดเวลาส่งหลักฐานแล้ว กรุณาตรวจสถานะหรือติดต่อเจ้าหน้าที่'); return; }
    save({ ...current, status: 'reviewing', slips: [...current.slips, { ...pending, time: Date.now() }] }, 'ลูกค้าส่งหลักฐาน · เข้าคิวรอตรวจและหยุดนับถอยหลัง');
    setPending(null); if (fileInput.current) fileInput.current.value = '';
  }

  function review() {
    const current = bookingRef.current;
    if (!current || !['reviewing', 'hold'].includes(current.status)) return;
    if (!note.trim()) { setNotice('กรุณาระบุรายละเอียดที่ต้องการแจ้งลูกค้า'); return; }
    const amount = Number(received);
    if (received === '' || !Number.isFinite(amount) || amount < 0 || amount > current.total && issue === 'short') { setNotice('กรุณาระบุยอดเงินเข้าที่ตรวจสอบแล้วให้ถูกต้อง'); return; }
    if (issue === 'short' && amount >= current.total) { setNotice('กรณีโอนขาด ยอดเงินเข้าต้องน้อยกว่ายอดจอง'); return; }
    const fixable = ISSUES[issue].fixable && current.fixCount < 1;
    save({ ...current, status: fixable ? 'correction' : 'hold', note: note.trim(), issue, received: amount, deadline: fixable ? Date.now() + FIX_MS : current.deadline, fixCount: current.fixCount + (fixable ? 1 : 0) }, `${ISSUES[issue].label} · ${fixable ? 'ให้เวลาแก้ไข 10 นาที' : 'พักให้เจ้าหน้าที่จัดการ'}`);
    setNow(Date.now()); setNote('');
  }

  function approve() {
    const current = bookingRef.current;
    if (!current || !['reviewing', 'hold'].includes(current.status)) return;
    if (received === '' || Number(received) !== current.total) { setNotice('อนุมัติได้เมื่อยืนยันยอดเงินเข้ารวมตรงยอดจอง หากยอดไม่ตรงให้เลือกแนวทางจัดการก่อน'); return; }
    save({ ...current, status: 'approved', received: Number(received), approvedAt: Date.now() }, 'เจ้าหน้าที่ยืนยันยอดเงินเข้าครบ · ออกตั๋วทดสอบ');
    setConfirm('');
  }

  function copyAndOpen() {
    try {
      messageRef.current.focus(); messageRef.current.select();
      if (!document.execCommand('copy')) throw new Error('Copy failed');
      const target = window.open(chatUrl, '_blank');
      if (target) { target.opener = null; setNotice('คัดลอกแล้ว เปิดเฉพาะแชททดสอบของคุณ กรุณากดวางและส่งเอง'); }
      else setNotice('คัดลอกแล้ว เบราว์เซอร์ปิดกั้นแท็บใหม่ กรุณาใช้ลิงก์เปิดแชทด้านล่าง');
    } catch { setNotice('กรุณาเลือกข้อความและคัดลอกเอง จากนั้นกดลิงก์เปิดแชทของคุณ'); }
  }

  function reset() {
    bookingRef.current = null; setBooking(null); setPending(null); setConfirm(''); setNotice(''); setAccepted(false); setNote('');
    urls.current.forEach(url => URL.revokeObjectURL(url)); urls.current = [];
  }

  return <main className="min-h-screen bg-[#F5EFE6] text-[#40342B]">
    <header className="bg-[#50382E] px-5 py-7 text-white">
      <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-4">
        <div><p className="text-xs font-bold tracking-wide text-amber-200">ตลาดนัดลาดสวายวินเทจ</p><h1 className="mt-2 text-2xl font-bold">ทดลองจองล็อครายวัน</h1><p className="mt-2 text-sm text-amber-50">ข้อมูลจำลองบนเครื่องนี้ · รีเฟรชแล้วเริ่มใหม่ · ไม่มีการรับเงินจริง</p></div>
        <a className="text-sm text-amber-100 underline" href="/line/chat-test">หน้าทดลองเปิดแชท</a>
      </div>
    </header>
    <div className="mx-auto max-w-6xl space-y-6 px-4 py-6 sm:px-6">
      <div className="flex flex-wrap gap-2" aria-label="เลือกมุมมองทดลอง">
        {[['customer', 'มุมลูกค้า', Store], ['staff', 'มุมเจ้าหน้าที่', ClipboardCheck]].map(([key, label, Icon]) => <button key={key} onClick={() => { setView(key); setNotice(''); }} className={`flex items-center gap-2 rounded-full px-5 py-3 text-sm font-bold cursor-pointer ${view === key ? 'bg-[#50382E] text-white' : 'border border-stone-300 bg-white'}`} aria-pressed={view === key}><Icon size={18} />{label}</button>)}
        {booking && <span role="status" className="ml-auto self-center rounded-full bg-white px-4 py-2 text-sm font-bold">{LABELS[booking.status]}</span>}
      </div>
      <p className="rounded-xl border border-amber-300 bg-amber-50 px-4 py-3 text-sm leading-6">ตัวอย่างราคาและล็อคสำหรับทดลองเท่านั้น ไฟล์แนบอยู่ในหน่วยความจำของหน้านี้ ไม่อัปโหลด ส่วนปุ่มแชทเปิดเฉพาะบัญชีทดสอบของคุณ</p>
      {notice && <p role="alert" className="rounded-xl border border-blue-200 bg-blue-50 p-4 text-sm leading-6">{notice}</p>}

      {view === 'customer' && !active && <div className="grid gap-6 lg:grid-cols-[1fr_360px]">
        <section className="rounded-2xl border border-stone-200 bg-white p-5 sm:p-7">
          <h2 className="text-lg font-bold">1. เลือกวันและล็อคว่าง</h2>
          {booking?.status === 'expired' && <p className="mt-3 text-sm text-red-700">รายการก่อนหมดเวลาแล้ว สามารถเริ่มจองทดสอบใหม่ได้</p>}
          <form id="booking-form" onSubmit={reserve} className="mt-5 space-y-5">
            <Field label="วันที่ขาย"><input required type="date" value={form.date} onChange={e => setForm({ ...form, date: e.target.value })} className={inputClass} /></Field>
            <div className="grid grid-cols-2 gap-3">{STALLS.map(item => <button key={item.id} type="button" onClick={() => setStall(item)} aria-pressed={stall.id === item.id} className={`cursor-pointer rounded-xl border-2 p-4 text-left ${stall.id === item.id ? 'border-[#80431D] ring-2 ring-amber-200' : 'border-transparent'} ${item.type === 'อาหาร' ? 'bg-[#E5F1D9]' : 'bg-[#D9EFF8]'}`}><strong className="block text-lg">{item.id}</strong><span className="text-xs">{item.type} · {money(item.price)} บาท</span></button>)}</div>
            <h2 className="pt-3 text-lg font-bold">2. ข้อมูลผู้จอง</h2>
            <Field label="ชื่อผู้จอง"><input required maxLength={80} value={form.name} onChange={e => setForm({ ...form, name: e.target.value })} autoComplete="name" className={inputClass} placeholder="ชื่อที่ใช้รับตั๋ว" /></Field>
            <Field label="สินค้าที่ขาย"><input required maxLength={150} value={form.product} onChange={e => setForm({ ...form, product: e.target.value })} className={inputClass} placeholder="เช่น ขนมไทย เสื้อผ้า" /></Field>
            <Field label="เบอร์โทร"><input required type="tel" inputMode="tel" pattern="0[0-9]{8,9}" maxLength={10} value={form.phone} onChange={e => setForm({ ...form, phone: e.target.value.replace(/\D/g, '') })} autoComplete="tel" className={inputClass} placeholder="เบอร์โทรติดต่อ" /></Field>
            <div className="flex items-center justify-between"><h2 className="text-lg font-bold">3. อุปกรณ์ไฟฟ้า</h2><button type="button" onClick={() => setInfo(true)} className="flex cursor-pointer items-center gap-1 text-sm font-bold text-[#80431D]"><Info size={17} />อัตราค่าไฟ</button></div>
            <div className="grid gap-4 sm:grid-cols-3">{[['light', 'หลอดไฟ ≤35W', '10 บาท / หลอด'], ['fan', 'พัดลม', '10 บาท / เครื่อง'], ['appliance', 'อุปกรณ์ >35W', '50 บาท / เครื่อง']].map(([key, label, hint]) => <Field key={key} label={label}><input type="number" min="0" max="20" step="1" required value={form[key]} onChange={e => setForm({ ...form, [key]: e.target.value === '' ? '' : Math.min(20, Math.max(0, Math.trunc(Number(e.target.value)))) })} className={inputClass} /><span className="block text-xs font-normal text-stone-500">{hint}</span></Field>)}</div>
            {form.appliance > 0 && <Field label="ชนิดอุปกรณ์ไฟฟ้า"><input required maxLength={150} value={form.appliances} onChange={e => setForm({ ...form, appliances: e.target.value })} className={inputClass} placeholder="เช่น หม้อทอด 1 เครื่อง หม้อหุงข้าว 1 เครื่อง" /></Field>}
          </form>
        </section>
        <aside className="h-fit space-y-5 rounded-2xl border border-stone-200 bg-white p-6 lg:sticky lg:top-6"><h2 className="text-lg font-bold">สรุปก่อนจอง</h2><p className="flex items-center gap-2 font-bold"><MapPin size={18} />ล็อค {stall.id} · {stall.type}</p>{form.date && <p className="text-sm">{dateLabel(form.date)}</p>}<Amounts booking={draft} /><p className="flex gap-2 rounded-xl bg-amber-50 p-3 text-sm"><Clock3 size={19} className="shrink-0" />กันล็อค 15 นาทีหลังยืนยัน กรุณาแนบหลักฐานภายในกำหนด</p><label className="flex items-start gap-3 text-sm leading-6"><input type="checkbox" checked={accepted} onChange={e => setAccepted(e.target.checked)} className="mt-1" />ฉันตรวจวัน ล็อค และยอดชำระแล้ว และเข้าใจว่านี่เป็นการทดลอง</label><button type="submit" form="booking-form" disabled={!accepted} className={`${buttonClass} w-full`}>ยืนยันจองทดสอบ · เริ่ม 15 นาที</button></aside>
      </div>}

      {view === 'customer' && active && <div className="grid gap-6 lg:grid-cols-[1fr_360px]">
        <section className="space-y-5 rounded-2xl border border-stone-200 bg-white p-6">
          <h2 className="text-xl font-bold">{booking.status === 'approved' ? 'ตั๋วยืนยันการจองตัวอย่าง' : 'การจองของคุณ'}</h2>
          <p className="text-xs text-stone-500">{booking.id}</p><p className="font-bold">{dateLabel(booking.date)} · ล็อค {booking.stall}</p>
          {canSubmit && <div className="rounded-xl bg-orange-50 p-5"><div className="flex items-center justify-between"><span>{booking.status === 'correction' ? 'เวลาแก้ไขหลักฐาน' : 'เวลาชำระเงินและส่งหลักฐาน'}</span><strong className="font-mono text-3xl text-orange-800" aria-label="เวลาที่เหลือ">{timer}</strong></div><p className="mt-2 text-xs">ภายใน {timeLabel(booking.deadline)} น.</p></div>}
          {booking.status === 'reserved' && <div className="space-y-2 rounded-xl border border-dashed border-stone-300 p-5"><p className="font-bold">ข้อมูลรับโอน — ตัวอย่าง</p><p className="text-sm">ธนาคาร / ชื่อบัญชี / เลขบัญชี จะแสดงเมื่อเชื่อมระบบจริง</p><p className="font-bold text-red-700">หน้าทดลองนี้ไม่ต้องโอนเงินจริง</p><p>ยอดทดสอบ {money(booking.total)} บาท</p></div>}
          {booking.status === 'correction' && <div className="space-y-2 rounded-xl bg-amber-50 p-4"><p className="font-bold">กรุณาแก้ไขหลักฐาน · {ISSUES[booking.issue]?.label}</p><p className="text-sm whitespace-pre-line">{booking.note}</p>{booking.issue === 'short' && <p className="font-bold">ยอดขาด {money(booking.total - booking.received)} บาท</p>}<p className="text-xs">ส่งเพิ่มที่เลขจองเดิม หลักฐานก่อนหน้ายังคงอยู่</p></div>}
          {canSubmit && <div className="space-y-4"><h3 className="font-bold">แนบหลักฐานการชำระเงิน</h3><input ref={fileInput} type="file" accept="image/jpeg,image/png,image/webp" onChange={chooseFile} aria-label="เลือกภาพหลักฐาน" className="block w-full text-sm file:mr-3 file:rounded-lg file:border-0 file:bg-stone-100 file:p-3" /><p className="text-xs text-stone-500">JPG, PNG, WebP ไม่เกิน 5 MB · ทดลองได้โดยไม่ใช้สลิปจริง</p><button type="button" onClick={() => { setPending({ name: 'หลักฐานจำลอง — ไม่มีธุรกรรมจริง', demo: true }); setNotice(''); }} className={secondaryClass}>ใช้หลักฐานจำลอง</button>{pending && <p className="rounded-lg bg-stone-50 p-3 text-sm">พร้อมส่ง: {pending.name}</p>}<button disabled={!pending} onClick={submitSlip} className={`${buttonClass} flex w-full items-center justify-center gap-2`}><Upload size={18} />ส่งหลักฐานให้เจ้าหน้าที่ตรวจ</button></div>}
          {booking.status === 'reviewing' && <div className="rounded-xl bg-blue-50 p-5"><ClipboardCheck className="mb-3 text-blue-700" /><h3 className="font-bold">ได้รับหลักฐานแล้ว รอเจ้าหน้าที่ตรวจสอบ</h3><p className="mt-2 text-sm leading-6">ล็อคยังถูกกันไว้ระหว่างตรวจ ไม่ปล่อยว่างเพราะเวลาจองเดิมหมด คุณสลับไปมุมเจ้าหน้าที่เพื่อทดลองตรวจได้</p></div>}
          {booking.status === 'hold' && <div className="rounded-xl bg-amber-50 p-5"><h3 className="font-bold">รอเจ้าหน้าที่จัดการ</h3><p className="mt-2 whitespace-pre-line text-sm">{booking.note}</p><p className="mt-3 text-xs">ยังไม่คืนล็อคอัตโนมัติ กรุณารอการตรวจสอบ</p></div>}
          {booking.status === 'approved' && <Ticket booking={booking} />}
          <button onClick={() => setView('staff')} className={secondaryClass}>ไปมุมเจ้าหน้าที่เพื่อลองขั้นตอนถัดไป</button>
        </section>
        <aside className="h-fit rounded-2xl border border-stone-200 bg-white p-6"><h3 className="mb-5 font-bold">รายละเอียดจอง</h3><p className="mb-2">{booking.name} · {booking.product}</p><p className="mb-5 flex items-center gap-2 text-sm text-stone-500"><Phone size={16} />{booking.phone}</p><Amounts booking={booking} />{booking.appliances && <p className="mt-3 text-sm text-stone-500">อุปกรณ์: {booking.appliances}</p>}<p className="mt-5 text-sm font-bold">หลักฐาน {booking.slips.length} รายการ</p></aside>
      </div>}

      {view === 'staff' && <div className="grid gap-6 lg:grid-cols-[1fr_360px]">
        <section className="space-y-5 rounded-2xl border border-stone-200 bg-white p-6">
          <h2 className="text-xl font-bold">ตรวจหลักฐานการจอง</h2>
          {!booking ? <div className="py-12 text-center text-stone-500"><ClipboardCheck className="mx-auto mb-4" /><p>ยังไม่มีรายการทดลอง</p><button onClick={() => setView('customer')} className={`${secondaryClass} mt-5`}>เริ่มจองในมุมลูกค้า</button></div> : <>
            <div className="rounded-xl bg-stone-50 p-4"><p className="text-xs text-stone-500">{booking.id}</p><p className="mt-2 font-bold">{booking.name} · ล็อค {booking.stall}</p><p className="mt-1 text-sm">{dateLabel(booking.date)} · {booking.product} · {booking.phone}</p><p className="mt-2 font-bold text-[#80431D]">ยอดที่ต้องชำระ {money(booking.total)} บาท</p></div>
            <div className="space-y-3">{booking.slips.length === 0 ? <p className="text-sm text-stone-500">ยังไม่ส่งหลักฐาน</p> : booking.slips.map((slip, index) => <div key={`${slip.time}-${index}`} className="rounded-xl border border-stone-200 p-4"><p className="mb-2 text-sm font-bold">หลักฐาน {index + 1} · {timeLabel(slip.time)} น.</p>{slip.demo ? <div className="rounded-lg border-2 border-dashed border-blue-200 bg-blue-50 p-8 text-center"><p className="font-bold text-blue-900">หลักฐานจำลอง</p><p className="mt-2 text-sm">ใช้ทดสอบคิวตรวจ ไม่มีธุรกรรมจริง</p></div> : <a href={slip.url} target="_blank" rel="noopener noreferrer"><Image unoptimized width={640} height={960} src={slip.url} alt={`หลักฐานแนบครั้งที่ ${index + 1}`} className="mx-auto max-h-96 max-w-full rounded-lg object-contain" /></a>}<p className="mt-2 break-all text-xs text-stone-500">{slip.name}</p></div>)}</div>
            {['reviewing', 'hold'].includes(booking.status) && <div className="space-y-5 border-t border-stone-200 pt-5"><Field label="ยอดเงินเข้ารวมที่เจ้าหน้าที่ตรวจสอบแล้ว (บาท)"><input type="number" min="0" step="0.01" value={received} onChange={e => setReceived(e.target.value)} className={inputClass} /><span className="block text-xs font-normal text-stone-500">ตัวทดลองใส่ยอดให้เริ่มต้น แก้ยอดเพื่อลองกรณีโอนขาด/เกินได้</span></Field><button onClick={() => Number(received) === booking.total && received !== '' ? setConfirm('approve') : setNotice('ยอดเงินเข้าต้องตรงยอดจองก่อนอนุมัติ')} className={`${buttonClass} w-full`}>อนุมัติและสร้างตั๋วทดสอบ</button><div className="rounded-xl border border-amber-200 bg-amber-50 p-4 space-y-4"><h3 className="font-bold">หลักฐานไม่ตรง / ต้องตรวจเพิ่ม</h3><Field label="เหตุผล"><select value={issue} onChange={e => { setIssue(e.target.value); setReceived(e.target.value === 'short' ? String(Math.max(0, booking.total - 50)) : e.target.value === 'over' ? String(booking.total + 50) : '0'); }} className={inputClass}>{Object.entries(ISSUES).map(([key, value]) => <option key={key} value={key}>{value.label}</option>)}</select></Field><Field label="รายละเอียดแจ้งลูกค้า"><textarea value={note} onChange={e => setNote(e.target.value)} rows={3} maxLength={500} className={inputClass} placeholder="ระบุสิ่งที่ต้องแก้ หรือสิ่งที่เจ้าหน้าที่ต้องตรวจเพิ่ม" /></Field><button onClick={review} className={`${secondaryClass} w-full`}>{ISSUES[issue].fixable && booking.fixCount < 1 ? 'ขอแก้ไข · ให้เวลา 10 นาที' : 'พักรายการให้เจ้าหน้าที่จัดการ'}</button><p className="text-xs leading-5 text-stone-600">ให้เวลาแก้ไขได้ 1 ครั้ง หากหมดเวลาแก้ไขจะพักให้ตรวจสอบก่อนคืนล็อค กรณีเกิน/ผิดบัญชี/ซ้ำ/ล่าช้าให้เจ้าหน้าที่จัดการ</p></div></div>}
            {['correction', 'hold', 'approved'].includes(booking.status) && <div className="space-y-3 border-t border-stone-200 pt-5"><h3 className="font-bold">ข้อความพร้อมส่งให้ลูกค้า</h3><textarea ref={messageRef} value={message} readOnly rows={8} className={inputClass} aria-label="ข้อความส่งให้ลูกค้าทดสอบ" /><button disabled={!chatUrl} onClick={copyAndOpen} className={`${buttonClass} w-full`}>คัดลอกและเปิดเฉพาะแชทของฉัน</button>{chatUrl && <a href={chatUrl} target="_blank" rel="noopener noreferrer" className="block text-center text-sm underline">เปิดแชททดสอบของฉัน</a>}<p className="text-xs text-stone-500">กดวางและส่งเองใน LINE OA Manager</p></div>}
            {booking.status === 'approved' && <Ticket booking={booking} />}
            {active && booking.status !== 'approved' && <button onClick={() => setConfirm('cancel')} className="cursor-pointer text-sm font-bold text-red-700 underline">ยกเลิกและคืนล็อคว่าง…</button>}
            <div className="border-t border-stone-200 pt-5"><h3 className="mb-3 font-bold">ประวัติรายการทดสอบ</h3><ol className="space-y-3 text-xs text-stone-600">{booking.history.map((item, index) => <li key={index}><time className="mr-3 font-mono">{timeLabel(item.time)}</time>{item.text}</li>)}</ol></div>
          </>}
        </section>
        <aside className="h-fit space-y-5 rounded-2xl border border-stone-200 bg-white p-6"><h3 className="font-bold">ผังจำลอง</h3><div className="grid grid-cols-2 gap-3">{STALLS.map(item => { const selected = active && booking.stall === item.id; return <div key={item.id} className={`rounded-xl border p-4 text-center ${selected ? booking.status === 'approved' ? 'border-red-300 bg-red-100' : 'border-orange-300 bg-orange-100' : item.type === 'อาหาร' ? 'border-green-200 bg-green-100' : 'border-sky-200 bg-sky-100'}`}><strong>{item.id}</strong><p className="mt-1 text-xs">{selected ? booking.status === 'approved' ? 'ชำระแล้ว' : 'กันล็อคไว้' : 'ว่าง'}</p></div>; })}</div><p className="text-xs leading-6 text-stone-500">สีส้ม: รอชำระ / รอตรวจ / ขอแก้ไข<br />สีแดง: อนุมัติชำระแล้ว</p><button disabled={!booking || !['reserved', 'correction'].includes(booking.status)} onClick={() => { const current = bookingRef.current; if (current && ['reserved', 'correction'].includes(current.status)) { const next = { ...current, deadline: Date.now() - 1 }; bookingRef.current = next; setBooking(next); } }} className={`${secondaryClass} w-full`}>จำลองหมดเวลา</button><button onClick={() => setConfirm('reset')} className={`${secondaryClass} flex w-full items-center justify-center gap-2`}><RefreshCw size={16} />เริ่มตัวอย่างใหม่</button></aside>
      </div>}
      <p className="pb-6 text-center text-xs text-stone-500">ข้อมูลและผังในหน้านี้เป็นตัวอย่าง ไม่เชื่อมฐานข้อมูลจองจริงหรือระบบรายเดือน</p>
    </div>

    {(info || confirm) && <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4" role="dialog" aria-modal="true" aria-labelledby="dialog-title"><section className="w-full max-w-md space-y-5 rounded-2xl bg-white p-6 shadow-xl"><h2 id="dialog-title" className="text-lg font-bold">{info ? 'อัตราค่าไฟต่อวัน' : confirm === 'approve' ? 'ยืนยันอนุมัติรายการทดสอบ' : confirm === 'cancel' ? 'ยกเลิกและคืนล็อคว่าง?' : 'เริ่มข้อมูลทดสอบใหม่?'}</h2>{info ? <div className="space-y-3 text-sm leading-7"><p>หลอดไฟไม่เกิน 35W: 10 บาทต่อหลอด</p><p>พัดลม: 10 บาทต่อเครื่อง</p><p>อุปกรณ์ไฟฟ้าเกิน 35W เช่น เตาไฟฟ้า หม้อทอด หม้อหุงข้าว: 50 บาทต่อเครื่อง</p><p className="text-stone-500">พัดลมคิดตามอัตราพัดลม แยกจากช่องอุปกรณ์ไฟฟ้า</p></div> : <p className="text-sm leading-7">{confirm === 'approve' ? 'ยืนยันว่าตรวจยอด ผู้รับ วันเวลา และหลักฐานแล้ว ตัวอย่างจะเปลี่ยนสถานะผังและสร้างตั๋ว โดยไม่ส่งข้อความอัตโนมัติ' : confirm === 'cancel' ? 'หากมีเงินเข้ามาแล้ว ต้องตกลงวิธีจัดการเงินกับลูกค้าก่อน ขั้นตอนนี้คืนล็อคแต่ไม่ได้คืนเงิน' : 'ข้อมูลและรูปแนบในตัวอย่างนี้จะถูกล้าง เริ่มทดลองใหม่ตั้งแต่เลือกล็อค'}</p>}<div className="flex gap-3"><button onClick={() => { setInfo(false); setConfirm(''); }} className={`${secondaryClass} flex-1`}>{info ? 'เข้าใจแล้ว' : 'กลับไปตรวจ'}</button>{!info && <button onClick={() => { if (confirm === 'approve') approve(); else if (confirm === 'reset') reset(); else { const current = bookingRef.current; if (current && current.status !== 'approved') save({ ...current, status: 'cancelled' }, 'เจ้าหน้าที่ยืนยันยกเลิกและคืนล็อคว่าง'); setConfirm(''); } }} className={`${buttonClass} flex-1`}>ยืนยัน</button>}</div></section></div>}
  </main>;
}

function Ticket({ booking }) {
  return <article className="space-y-4 rounded-xl border-2 border-emerald-200 bg-emerald-50/40 p-5" aria-label="ตั๋วตัวอย่าง">
    <div className="flex items-center gap-2 font-bold text-emerald-800"><CheckCircle2 size={22} />ตั๋วตัวอย่าง · ไม่มีการรับเงินจริง</div><p className="text-xs text-stone-500">{booking.id}</p><p className="text-lg font-bold">{dateLabel(booking.date)} · ล็อค {booking.stall}</p><p>{booking.name} · {booking.product}</p><Amounts booking={booking} /><div className="flex justify-between border-t border-dashed pt-3 text-sm font-bold text-emerald-800"><span>ชำระแล้ว (จำลอง)</span><span>{money(booking.received)} บาท</span></div><p className="text-xs leading-6 text-stone-600">นำสินค้าลงจากรถให้เรียบร้อย แล้วนำรถไปจอดที่ลานจอดพ่อค้าแม่ค้าก่อนกลับมาจัดร้าน</p>
  </article>;
}
