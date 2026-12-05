'use client';

import { useId, useState } from 'react';
import { Plus, Search, Store, X } from 'lucide-react';
import { cleanStallName } from '@/utils/numberHelper';
import { getBookingLineDateFormat } from '@/utils/thaiDateHelper';
import CustomerDailyBookingOptions from './CustomerDailyBookingOptions';

const foodStyle = { backgroundColor: '#DCEDC8', borderColor: '#AED581', color: '#33691E' };
const generalStyle = { backgroundColor: '#B3E5FC', borderColor: '#81D4FA', color: '#01579B' };

export default function CustomerBookingCartModal({ items, date, sameDay, onClose, onRemove, onAdd, availableStalls = [], loading = false, minimized = false }) {
  const [showPicker, setShowPicker] = useState(false);
  const [query, setQuery] = useState('');
  const pickerId = useId();
  const matches = availableStalls.filter(item => cleanStallName(item.stall.name).toLocaleLowerCase().includes(query.trim().toLocaleLowerCase()));
  const blocked = !sameDay || items.some(item => !item.available);
  const allFood = items.every(item => item.stall.type === 'อาหาร');
  const allGeneral = items.every(item => item.stall.type !== 'อาหาร');
  const zone = allFood ? 'โซนอาหาร' : allGeneral ? 'โซนทั่วไป' : 'รายการจอง';
  const theme = allFood ? foodStyle : allGeneral ? generalStyle : { backgroundColor: '#FAEBD7', borderColor: '#8B4513', color: '#5D4037' };
  return <div hidden={minimized} className={minimized ? 'hidden' : 'fixed inset-0 z-50 bg-black/60 backdrop-blur-sm p-3 flex items-center justify-center'}>
    <section role="dialog" aria-modal="true" aria-labelledby="booking-cart-title" style={{ borderColor: theme.borderColor }} className="bg-[#FFFDF9] rounded-2xl border-2 shadow-2xl w-full max-w-md max-h-[90dvh] flex flex-col overflow-hidden">
      <header style={theme} className="px-3 sm:px-4 py-3 border-b flex items-center gap-2 shrink-0"><Store className="w-4 h-4 shrink-0" /><h2 id="booking-cart-title" className="font-extrabold text-sm sm:text-base flex-1 min-w-0 flex items-center flex-wrap gap-x-2 gap-y-1"><span>{zone}</span><span className="font-bold text-sm border-l border-current/25 pl-2">{getBookingLineDateFormat(date)}</span></h2><button type="button" onClick={onClose} aria-label="ปิดรายการจอง" className="cursor-pointer p-2 -mr-1 shrink-0"><X className="w-5 h-5" /></button></header>
      <div className="p-4 overflow-y-auto min-h-0 space-y-3">
        <div className="flex items-start gap-3">
          <div className="min-w-0 flex-1">
            <p className="text-[11px] font-bold text-gray-500 mb-2">ล็อคที่เลือก · {items.length} ล็อค</p>
            <ul className="flex flex-wrap gap-1.5">{items.map(item => <li key={item.stall.name} style={item.stall.type === 'อาหาร' ? foodStyle : generalStyle} className="border rounded-lg flex items-center font-extrabold text-lg pl-2.5"><span>{cleanStallName(item.stall.name)}</span><button type="button" onClick={() => onRemove(item.stall.name)} aria-label={`ลบล็อค ${cleanStallName(item.stall.name)}`} className="cursor-pointer p-2"><X className="w-3.5 h-3.5" /></button></li>)}</ul>
          </div>
          <button type="button" disabled={!sameDay} onClick={() => { setShowPicker(!showPicker); setQuery(''); }} aria-expanded={showPicker} aria-controls={pickerId} className="shrink-0 mt-5 flex items-center gap-1 rounded-lg border border-[#8B4513]/30 bg-[#FAEBD7] text-[#8B4513] px-2.5 py-3 font-bold text-xs cursor-pointer disabled:opacity-40"><Plus className="w-4 h-4" />เพิ่มล็อค</button>
        </div>
        {showPicker && <section id={pickerId} aria-label="เลือกล็อคเพิ่ม" className="rounded-xl border border-[#8B4513]/30 bg-white shadow-sm overflow-hidden">
          <div className="p-2 border-b border-[#D7CCC8]/60 flex items-center gap-2"><Search className="w-4 h-4 text-[#8B4513] shrink-0" /><input autoFocus aria-label="ค้นหาเลขล็อคว่าง" placeholder="ค้นหาเลขล็อค เช่น 74/8" value={query} onChange={event => setQuery(event.target.value)} onKeyDown={event => { if (event.key === 'Escape') setShowPicker(false); }} className="min-w-0 flex-1 py-2 text-base text-[#4A3B32] outline-none" /><button type="button" aria-label="ปิดตัวเลือกล็อค" onClick={() => setShowPicker(false)} className="p-2 text-gray-500 cursor-pointer"><X className="w-4 h-4" /></button></div>
          <p className="px-3 py-2 text-[11px] text-gray-500">เฉพาะล็อคว่างในวันที่เลือก · แตะเพื่อเพิ่ม</p>
          <div className="max-h-48 overflow-y-auto overscroll-contain divide-y divide-gray-100">
            {loading ? <p role="status" className="p-3 text-xs text-gray-500">กำลังตรวจสอบล็อคว่าง…</p> : matches.length ? matches.map(item => <button key={item.stall.name} type="button" onClick={() => { onAdd(item.stall, item.price); setQuery(''); setShowPicker(false); }} aria-label={`เพิ่มล็อค ${cleanStallName(item.stall.name)}`} className="w-full flex items-center gap-2 px-3 py-3 text-left hover:bg-amber-50 cursor-pointer"><span style={item.stall.type === 'อาหาร' ? foodStyle : generalStyle} className="border rounded-md px-2 py-1 font-bold text-sm">{cleanStallName(item.stall.name)}</span><span className="text-[11px] text-gray-500 flex-1">{item.stall.type === 'อาหาร' ? 'โซนอาหาร' : 'โซนทั่วไป'}</span><span className="font-bold text-xs text-[#5D4037]">{item.price.toLocaleString('th-TH')} บาท</span><Plus className="w-4 h-4 text-[#8B4513]" /></button>) : <p role="status" className="p-3 text-xs text-gray-500">{query.trim() ? 'ไม่พบล็อคว่างที่ตรงกับการค้นหา' : 'ไม่มีล็อคว่างให้เพิ่มในวันนี้'}</p>}
          </div>
        </section>}
        <div className="flex items-center justify-between gap-2 rounded-lg border px-3 py-2" style={theme}><span className="text-xs font-bold">{blocked ? 'กรุณาตรวจสอบล็อค' : 'ว่างพร้อมจอง'}</span><span className="text-sm font-black">{items.reduce((sum, item) => sum + item.price, 0).toLocaleString('th-TH')} <span className="text-[10px] font-normal">บาท/วัน</span></span></div>
        {!sameDay && <p role="alert" className="text-xs text-red-700">วันบนผังเปลี่ยนไปแล้ว กรุณาเลือกวันเดิมบนผังหรือล้างรายการก่อนดำเนินการต่อ</p>}
        {sameDay && items.some(item => !item.available) && <p role="alert" className="text-xs text-red-700">ล็อค {items.filter(item => !item.available).map(item => cleanStallName(item.stall.name)).join(', ')} ไม่ว่างแล้ว กรุณาลบออกก่อน</p>}
        <CustomerDailyBookingOptions selectedStall={items[0].stall} selectedDate={date} bookingItems={items.map(item => ({ name: item.stall.name, price: item.price }))} blocked={blocked} />
      </div>
    </section>
  </div>;
}
