'use client';

import { useState } from 'react';

const TEST_MESSAGE = 'ข้อความทดสอบจากหน้าจอง: คัดลอกข้อความและเปิดแชทสำเร็จ เจ้าหน้าที่กดวางแล้วกดส่งได้ครับ (ทดสอบเท่านั้น ไม่มีการจองล็อคหรือรับชำระเงินจริง)';

export default function ChatTest({ chatUrl }) {
  const [status, setStatus] = useState('');
  const [busy, setBusy] = useState(false);
  const [copied, setCopied] = useState(false);

  function copyAndOpen() {
    if (busy || !chatUrl) return;
    setBusy(true);
    setCopied(false);
    try {
      // Copy only this visible message during the user gesture. Never read
      // the clipboard or request broad clipboard access.
      const message = document.getElementById('test-message');
      message.focus();
      message.select();
      if (!document.execCommand('copy')) throw new Error('Copy failed');
      setCopied(true);
      const chatWindow = window.open(chatUrl, '_blank');
      if (chatWindow) {
        chatWindow.opener = null;
        setStatus('คัดลอกแล้วและเปิดแชทของคุณแล้ว กดวางในช่องข้อความ แล้วตรวจสอบก่อนกดส่ง');
      } else {
        setStatus('คัดลอกแล้ว แต่เบราว์เซอร์ปิดกั้นแท็บใหม่ กรุณากดเปิดแชทด้านล่าง');
      }
    } catch {
      setStatus('คัดลอกอัตโนมัติไม่สำเร็จ กรุณาเลือกข้อความด้านบนแล้วคัดลอกเอง จากนั้นกดเปิดแชท');
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="min-h-screen bg-[#F5EFE6] px-5 py-12 text-[#4A3B32]">
      <section className="mx-auto max-w-xl overflow-hidden rounded-3xl border border-amber-800/20 bg-white shadow-lg">
        <header className="bg-[#5D4037] p-7 text-white">
          <p className="text-sm text-amber-200">ตลาดนัดลาดสวายวินเทจ · หน้าทดลอง</p>
          <h1 className="mt-2 text-2xl font-bold">คัดลอกและเปิดแชท</h1>
          <p className="mt-2 text-sm text-amber-50">ปลายทาง: บัญชีของคุณที่ส่ง “.” เวลา 13.10 น.</p>
        </header>
        <div className="space-y-5 p-7">
          <p className="text-sm leading-7">ปุ่มนี้คัดลอกข้อความและเปิดแชทส่วนตัวของคุณใน LINE OA Manager จากนั้นกดวางด้วย Ctrl+V หรือ ⌘V แล้วกดส่งเอง</p>
          <label className="block text-sm font-bold" htmlFor="test-message">ข้อความทดสอบ</label>
          <textarea id="test-message" readOnly value={TEST_MESSAGE} rows={5} className="w-full resize-none rounded-xl border border-stone-300 bg-stone-50 p-4 text-sm leading-7" />
          <button type="button" onClick={copyAndOpen} disabled={busy || !chatUrl} className="w-full cursor-pointer rounded-xl bg-[#8B4513] px-5 py-4 font-bold text-white disabled:cursor-not-allowed disabled:opacity-50">
            {busy ? 'กำลังคัดลอก…' : 'คัดลอกและเปิดแชทของฉัน'}
          </button>
          {!chatUrl && <p role="alert" className="text-sm text-red-700">ยังไม่ได้กำหนดแชททดสอบบนเครื่องนี้</p>}
          {status && <p role="status" className="rounded-xl bg-amber-50 p-4 text-sm leading-7">{status}</p>}
          {status && chatUrl && <a href={chatUrl} target="_blank" rel="noopener noreferrer" className="block text-center text-sm font-bold underline">{copied ? 'เปิดแชทของฉันอีกครั้ง' : 'เปิดแชทหลังคัดลอกข้อความเอง'}</a>}
          <p className="text-xs text-stone-500">ไม่มีการจอง รับชำระ หรือส่งข้อความอัตโนมัติจากหน้านี้</p>
        </div>
      </section>
    </main>
  );
}
