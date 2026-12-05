import { NextResponse } from 'next/server';

// SAFETY KILL-SWITCH: Debt notification to LINE is completely shut down
export async function POST(req) {
  console.log('[LINE Notify Debt] Triggered, but LINE outbound messaging is completely disabled.');
  return NextResponse.json({
    success: true,
    disabled: true,
    message: 'การส่งข้อความแจ้งเตือนทาง LINE ถูกปิดใช้งานชั่วคราวเพื่อความปลอดภัย'
  });
}
