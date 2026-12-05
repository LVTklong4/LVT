'use client';

import { useState } from 'react';
import KioskStallDetailModal from '@/components/booking/modals/KioskStallDetailModal';

const EXAMPLES = [
  { name: '10', type: 'อาหาร', price: 300 },
  { name: '11', type: 'อาหาร', price: 300 },
  { name: '12', type: 'เสื้อผ้า', price: 150 },
  { name: '13', type: 'เสื้อผ้า', price: 150, occupied: true },
];

export default function BookingChoiceTest() {
  const [selected, setSelected] = useState(null);
  const [date, setDate] = useState('2026-11-21');
  return <main className="min-h-screen bg-[#F5EFE6] px-5 py-10 text-[#40342B]">
    <section className="mx-auto max-w-xl space-y-6">
      <header><p className="text-sm font-bold text-[#80431D]">ตลาดนัดลาดสวายวินเทจ · ทดลองบนเครื่องนี้</p><h1 className="mt-2 text-2xl font-bold">เลือกล็อค แล้วเลือกวิธีจอง</h1><p className="mt-3 text-sm leading-7 text-stone-600">จิ้มล็อคว่างเพื่อดูสองทางเลือก: ให้เจ้าหน้าที่ช่วยผ่าน LINE หรือกรอกข้อมูลเอง หน้านี้ใช้ล็อคและราคาจำลอง</p></header>
      <label className="block space-y-2 text-sm font-bold"><span>วันที่ขาย (ทดลอง)</span><input type="date" value={date} required onChange={event => { if (event.target.value) setDate(event.target.value); }} className="block w-full rounded-xl border border-stone-300 bg-white p-3" /></label>
      <div className="grid grid-cols-2 gap-4">{EXAMPLES.map(stall => <button key={stall.name} onClick={() => setSelected(stall)} className={`cursor-pointer rounded-2xl border p-6 text-left transition hover:shadow-md ${stall.occupied ? 'border-red-200 bg-red-100' : stall.type === 'อาหาร' ? 'border-green-200 bg-[#E5F1D9]' : 'border-sky-200 bg-[#D9EFF8]'}`}><strong className="text-3xl">{stall.name}</strong><p className="mt-3 text-sm">{stall.type} · {stall.occupied ? 'จองแล้ว' : 'ว่าง'}</p><p className="mt-1 text-xs">ค่าเช่าตัวอย่าง {stall.price} บาท</p></button>)}</div>
      <a href="/kiosk" className="block text-sm font-bold text-[#80431D] underline">เปิดผังลูกค้าเดิมบน local</a>
      <p className="text-xs leading-6 text-stone-500">ยังไม่กันล็อค ไม่รับเงิน และไม่ส่งข้อความอัตโนมัติ</p>
    </section>
    <KioskStallDetailModal showModal={!!selected} setShowModal={show => { if (!show) setSelected(null); }} selectedStall={selected} selectedBooking={selected?.occupied ? { product: 'สินค้าทดสอบ' } : null} selectedDate={date} getStallStatus={stall => ({ isVacant: !stall.occupied, price: stall.price, product: stall.occupied ? 'สินค้าทดสอบ' : '' })} />
  </main>;
}
