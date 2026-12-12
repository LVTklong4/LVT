'use client';

import React, { useEffect, useRef, useState } from 'react';
import { useParams } from 'next/navigation';
import { CheckCircle2, Eraser, FileText, PenTool, AlertCircle } from 'lucide-react';

export default function RoomSignPage() {
  const params = useParams();
  const token = params?.token;

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [role, setRole] = useState(''); // 'lessor' | 'tenant' | 'witness1' | 'witness2'
  const [contract, setContract] = useState(null);
  const [witnessNameInput, setWitnessNameInput] = useState('');
  const [hasDrawn, setHasDrawn] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [signedSuccess, setSignedSuccess] = useState(false);

  const canvasRef = useRef(null);
  const isDrawingRef = useRef(false);

  useEffect(() => {
    if (!token) return;
    (async () => {
      try {
        const res = await fetch(`/api/room/sign?token=${encodeURIComponent(token)}`);
        const data = await res.json();
        if (!data.success) {
          setError(data.error || 'ไม่พบข้อมูลสัญญา');
        } else {
          setRole(data.role);
          setContract(data.contract);
          const alreadySigned =
            (data.role === 'lessor' && Boolean(data.contract?.lessor_signature)) ||
            (data.role === 'tenant' && Boolean(data.contract?.tenant_signature)) ||
            (data.role === 'witness1' && Boolean(data.contract?.witness1_signature)) ||
            (data.role === 'witness2' && Boolean(data.contract?.witness2_signature));
          if (alreadySigned) setSignedSuccess(true);
        }
      } catch (e) {
        setError('เกิดข้อผิดพลาดในการเชื่อมต่อเซิร์ฟเวอร์');
      } finally {
        setLoading(false);
      }
    })();
  }, [token]);

  const getPos = (e) => {
    const canvas = canvasRef.current;
    const rect = canvas.getBoundingClientRect();
    const clientX = e.touches ? e.touches[0].clientX : e.clientX;
    const clientY = e.touches ? e.touches[0].clientY : e.clientY;
    return {
      x: ((clientX - rect.left) / rect.width) * canvas.width,
      y: ((clientY - rect.top) / rect.height) * canvas.height
    };
  };

  const startDraw = (e) => {
    e.preventDefault();
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    const pos = getPos(e);
    ctx.beginPath();
    ctx.moveTo(pos.x, pos.y);
    ctx.lineWidth = 3;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.strokeStyle = '#1e293b';
    isDrawingRef.current = true;
  };

  const draw = (e) => {
    if (!isDrawingRef.current) return;
    e.preventDefault();
    const canvas = canvasRef.current;
    const ctx = canvas.getContext('2d');
    const pos = getPos(e);
    ctx.lineTo(pos.x, pos.y);
    ctx.stroke();
    setHasDrawn(true);
  };

  const endDraw = () => {
    isDrawingRef.current = false;
  };

  const clearCanvas = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    setHasDrawn(false);
  };

  const isWitness = role === 'witness1' || role === 'witness2';

  const handleSubmitSignature = async () => {
    if (isWitness && !witnessNameInput.trim()) {
      alert('กรุณากรอกชื่อ-นามสกุลพยานก่อนกดยืนยันครับ');
      return;
    }
    if (!hasDrawn) {
      alert('กรุณาเซ็นชื่อในช่องด้านบนก่อนกดยืนยันครับ');
      return;
    }
    setSubmitting(true);
    try {
      const dataUrl = canvasRef.current.toDataURL('image/png');
      const res = await fetch('/api/room/sign', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          token,
          signatureDataUrl: dataUrl,
          signerName: isWitness ? witnessNameInput.trim() : undefined
        })
      });
      const data = await res.json();
      if (!data.success) {
        alert(data.error || 'บันทึกลายเซ็นไม่สำเร็จ');
        return;
      }
      setContract(data.contract);
      setSignedSuccess(true);
    } catch (e) {
      alert('เกิดข้อผิดพลาดในการเชื่อมต่อ');
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) {
    return (
      <div className="min-h-[100dvh] bg-stone-100 flex items-center justify-center p-4">
        <div className="text-sm font-bold text-stone-600">กำลังโหลดข้อมูลสัญญา...</div>
      </div>
    );
  }

  if (error || !contract) {
    return (
      <div className="min-h-[100dvh] bg-stone-100 flex items-center justify-center p-4">
        <div className="bg-white rounded-2xl shadow-md p-6 max-w-md w-full text-center space-y-3 border border-red-200">
          <AlertCircle className="w-10 h-10 text-red-500 mx-auto" />
          <h1 className="font-black text-base text-stone-800">ไม่สามารถเปิดสัญญาได้</h1>
          <p className="text-xs text-stone-600">{error || 'ไม่พบข้อมูลสัญญา'}</p>
        </div>
      </div>
    );
  }

  const roleLabel =
    role === 'lessor' ? 'ผู้ให้เช่า (Lessor)'
    : role === 'tenant' ? 'ผู้เช่า (Tenant)'
    : role === 'witness1' ? 'พยาน 1 (Witness 1)'
    : 'พยาน 2 (Witness 2)';
  const signerName =
    role === 'lessor' ? 'นางสาวปณตพร ขอจุลซ้วน'
    : role === 'tenant' ? contract.tenant_name
    : role === 'witness1' ? (contract.witness1_name || witnessNameInput || 'พยานคนที่ 1')
    : (contract.witness2_name || witnessNameInput || 'พยานคนที่ 2');
  const existingSigUrl =
    role === 'lessor' ? contract.lessor_signature
    : role === 'tenant' ? contract.tenant_signature
    : role === 'witness1' ? contract.witness1_signature
    : contract.witness2_signature;

  return (
    <div className="min-h-[100dvh] bg-stone-100 py-6 px-3 sm:px-6">
      <div className="max-w-2xl mx-auto bg-white rounded-2xl shadow-lg border border-stone-200 overflow-hidden">
        <div className="bg-red-600 text-white px-5 py-4 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <FileText className="w-5 h-5" />
            <div>
              <h1 className="font-black text-base">ลงนามสัญญาเช่าห้องตลาดนัดลาดสวายวินเทจ</h1>
              <p className="text-xs text-red-100">เลขที่สัญญา: {contract.contract_no} · ห้อง {contract.room_no}</p>
            </div>
          </div>
          <span className="px-2.5 py-1 bg-white/20 rounded-full text-xs font-bold">
            {roleLabel}
          </span>
        </div>

        <div className="p-5 space-y-4 text-xs sm:text-sm text-stone-700">
          <div className="bg-stone-50 rounded-xl p-4 border border-stone-200 grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <div><span className="font-bold text-stone-500">ผู้เช่า:</span> <span className="font-bold text-stone-900">{contract.tenant_name}</span></div>
            <div><span className="font-bold text-stone-500">ห้องเช่า:</span> <span className="font-bold text-stone-900">52/34 {contract.room_no}</span></div>
            <div><span className="font-bold text-stone-500">ค่าเช่าต่อเดือน:</span> <span className="font-bold text-emerald-700">{Number(contract.rent_amount || 0).toLocaleString()} บาท</span></div>
            <div><span className="font-bold text-stone-500">เงินประกัน:</span> <span className="font-bold text-stone-900">{Number(contract.deposit_amount || 0).toLocaleString()} บาท</span></div>
            <div className="sm:col-span-2"><span className="font-bold text-stone-500">ระยะเวลาเช่า:</span> {contract.start_date} ถึง {contract.end_date || 'ไม่มีกำหนด'}</div>
          </div>

          <details className="bg-amber-50/50 border border-amber-200 rounded-xl p-3.5" open>
            <summary className="font-bold text-amber-950 cursor-pointer select-none">
              อ่านข้อตกลงและเงื่อนไขสัญญาเช่า (ข้อ 1 - ข้อ 12)
            </summary>
            <div className="mt-3 space-y-2 text-xs text-stone-700 max-h-60 overflow-y-auto pr-2 leading-relaxed">
              <p><strong>ข้อ 1</strong> ผู้ให้เช่าตกลงให้เช่าทรัพย์สินที่ให้เช่า และผู้เช่าตกลงรับเช่าทรัพย์สินที่ให้เช่าตามที่ระบุไว้ในสัญญาฉบับนี้</p>
              <p><strong>ข้อ 2</strong> วัตถุประสงค์ของการเช่าทรัพย์สินที่ให้เช่าเพื่อใช้สำหรับขายสินค้า ประเภทสินค้าที่ระบุไว้ในสัญญาฉบับนี้ ในพื้นที่ตลาดนัดลาดสวายวินเทจ</p>
              <p><strong>ข้อ 3</strong> ผู้เช่าตกลงที่จะชำระค่าเช่าทรัพย์สินที่ให้เช่าเป็นรายเดือนให้กับผู้ให้เช่า ภายในวันที่ 5 ของทุกเดือน ณ สำนักงานตลาดนัดลาดสวายวินเทจ หรือโอนเข้าบัญชี บริษัทเดอะเบสพัฒนาและธุรกิจ เลขที่บัญชี 204-1-25235-1 ออมทรัพย์ หากผิดนัดชำระค่าเช่า ผู้เช่าจำต้องชำระค่าปรับวันละ 100 บาท</p>
              <p><strong>ข้อ 4</strong> ผู้เช่าตกลงมอบ “เงินประกัน” ไว้กับผู้ให้เช่าเพื่อประกันความเสี่ยงและชดเชยความเสียหายที่อาจเกิดขึ้นนอกเหนือจากการสึกหรอตามปกติ และคืนให้เมื่อสัญญาสิ้นสุดลงหลังหักค่าเสียหายหรือหนี้ค้างชำระ</p>
              <p><strong>ข้อ 5</strong> ผู้เช่าตกลงชำระค่าสาธารณูปโภคเองทั้งหมด, ไม่ดัดแปลง/ต่อเติม/รื้อถอนโดยไม่ได้รับอนุญาตเป็นลายลักษณ์อักษร, ยินยอมให้ตรวจดูทรัพย์สินทุก 2 เดือน, สงวนรักษาทรัพย์สิน, ห้ามให้เช่าช่วงหรือโอนสิทธิ, ไม่ก่อความเดือดร้อนรำคาญ, ไม่กระทำการผิดกฎหมาย และรับผิดชอบความเสียหายตามมูลค่าจริง</p>
              <p><strong>ข้อ 6-9</strong> ผู้ให้เช่าซ่อมแซมตามหน้าที่และคืนเงินประกันเมื่อครบกำหนดและไม่มีความเสียหาย; หากผู้เช่าไม่ปฏิบัติตามสัญญาหรือถูกศาลสั่งยึดทรัพย์ หรือค้างชำระติดต่อกัน 2 เดือน สัญญาเป็นอันระงับทันที ผู้ให้เช่ามีสิทธิริบเงินประกันและเข้าครอบครองทรัพย์สิน</p>
              <p><strong>ข้อ 10-12</strong> ห้ามนำสัตว์เลี้ยงมาเลี้ยงในบริเวณพื้นที่, ผู้เช่าได้ตรวจตราทรัพย์สินและเลขมิเตอร์เรียบร้อยแล้ว, หากอยู่ไม่ครบระยะเวลาเช่าอาจจะไม่ได้รับเงินค่าเช่าล่วงหน้าคืน</p>
            </div>
          </details>

          {signedSuccess ? (
            <div className="bg-emerald-50 border border-emerald-300 rounded-xl p-5 text-center space-y-2">
              <CheckCircle2 className="w-10 h-10 text-emerald-600 mx-auto" />
              <h2 className="font-black text-base text-emerald-900">ลงนามในสัญญาเรียบร้อยแล้ว</h2>
              <p className="text-xs text-emerald-700">
                ในนาม <strong>{roleLabel}</strong> ({signerName})
              </p>
              {existingSigUrl && (
                <img
                  src={existingSigUrl}
                  alt="ลายเซ็น"
                  className="max-h-24 mx-auto bg-white rounded-lg border border-emerald-200 p-2 mt-2"
                />
              )}
            </div>
          ) : (
            <div className="space-y-3">
              {isWitness && (
                <div className="space-y-1">
                  <label className="font-bold text-stone-800 block">ชื่อ-นามสกุลพยาน *</label>
                  <input
                    type="text"
                    value={witnessNameInput}
                    onChange={(e) => setWitnessNameInput(e.target.value)}
                    placeholder="กรอกชื่อ-นามสกุลพยาน"
                    className="w-full p-2.5 border border-stone-300 rounded-xl bg-white font-bold text-sm text-stone-900 focus:outline-none focus:ring-2 focus:ring-red-500"
                  />
                </div>
              )}
              <div className="flex items-center justify-between">
                <label className="font-extrabold text-stone-800 flex items-center gap-1.5">
                  <PenTool className="w-4 h-4 text-red-600" />
                  ลงลายมือชื่อ ({roleLabel}: {signerName})
                </label>
                <button
                  type="button"
                  onClick={clearCanvas}
                  className="px-2.5 py-1 bg-stone-200 hover:bg-stone-300 text-stone-700 rounded-lg text-xs font-bold flex items-center gap-1 cursor-pointer"
                >
                  <Eraser className="w-3.5 h-3.5" /> ล้างลายเซ็น
                </button>
              </div>

              <div className="border-2 border-dashed border-stone-400 rounded-xl bg-stone-50 overflow-hidden touch-none">
                <canvas
                  ref={canvasRef}
                  width={600}
                  height={220}
                  onMouseDown={startDraw}
                  onMouseMove={draw}
                  onMouseUp={endDraw}
                  onMouseLeave={endDraw}
                  onTouchStart={startDraw}
                  onTouchMove={draw}
                  onTouchEnd={endDraw}
                  className="w-full h-44 sm:h-52 cursor-crosshair block"
                />
              </div>

              <button
                type="button"
                disabled={submitting}
                onClick={handleSubmitSignature}
                className="w-full py-3.5 bg-red-600 hover:bg-red-700 text-white rounded-xl font-black text-sm shadow-md transition-all cursor-pointer disabled:opacity-50"
              >
                {submitting ? 'กำลังบันทึกลายเซ็น...' : 'ยืนยันลงลายมือชื่อในสัญญา'}
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
