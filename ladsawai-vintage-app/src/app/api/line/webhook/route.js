import { NextResponse } from 'next/server';

// SAFETY KILL-SWITCH: Outbound LINE responses and auto-replies are completely shut down
export async function POST(req) {
  console.log('[LINE Webhook] Event received, but all auto-replies are disabled by administrator.');
  return NextResponse.json({ success: true, message: 'Webhook received but outbound messaging is disabled' });
}
