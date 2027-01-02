import { NextResponse } from 'next/server';
import { getSupabaseAdmin } from '@/lib/supabaseAdmin';
import {
  verifyLineSignature,
  replyLineMessage,
  buildFlexAlreadyRegistered,
  buildFlexUnregistered,
  buildFlexContractSummary,
  getBookingMonthKey,
  getBangkokCurrentMonthKey,
  normalizeThaiPhoneNumber
} from '@/services/line/lineService';
import {
  getLineLiffId,
  isLineSelfServiceEnabled,
  isLineTestMode,
  isLineTestUser
} from '@/services/line/lineAuthService';
import { fetchUnifiedCustomerPortfolio } from '@/services/line/lineCustomerDataService';
import {
  buildUnifiedBalanceFlexMessage,
  buildCustomerQuickReply
} from '@/services/line/lineRichFlexService';

// Disable Next.js body parser to get raw text for HMAC verification
export async function POST(req) {
  try {
    const rawBody = await req.text();
    const signature = req.headers.get('x-line-signature');

    // 1. Verify Signature
    if (!verifyLineSignature(rawBody, signature)) {
      console.warn('[LINE Webhook] Invalid Signature');
      return NextResponse.json({ error: 'Invalid signature' }, { status: 401 });
    }

    const body = JSON.parse(rawBody);
    const events = body.events || [];

    const liffId = getLineLiffId();
    const liffUrl = `https://liff.line.me/${liffId}`;
    const supabaseAdmin = getSupabaseAdmin();

    // 2. Process each incoming event
    for (const event of events) {
      // Only reply in 1:1 chats so customer account cards never leak into group chats
      if (event.source?.type !== 'user') continue;

      const userId = event.source?.userId;
      const replyToken = event.replyToken;

      // Skip dummy events from LINE Webhook verification tool
      if (!replyToken || replyToken === '00000000000000000000000000000000') continue;

      // STRICT TEST-MODE SILENCE: While LINE_TEST_MODE=true, do NOT reply to ANY real customer!
      // Only accounts listed in LINE_TEST_USER_IDS receive bot replies.
      if (isLineTestMode() && !isLineTestUser(userId)) {
        continue;
      }

      const newFlowEnabled = isLineSelfServiceEnabled(userId);

      // Handle Follow / Unblock
      if (event.type === 'follow') {
        const welcomeMsg = {
          type: 'text',
          text: 'สวัสดีค่ะ 🙏 ตลาดนัดลาดสวายวินเทจยินดีให้บริการค่ะ หากเป็นผู้ค้าประจำหรือผู้เช่าห้อง สามารถพิมพ์ "เช็คยอด" ในแชทนี้ได้เลยค่ะ'
        };
        if (newFlowEnabled) {
          welcomeMsg.quickReply = buildCustomerQuickReply({ liffUrl });
        }
        await replyLineMessage(replyToken, [welcomeMsg]);
        continue;
      }

      // Handle Text Message
      if (event.type === 'message' && event.message?.type === 'text') {
        const text = (event.message.text || '').trim();
        const lower = text.toLowerCase();

        const isCheckBalance =
          text === 'เช็คยอด' ||
          text === 'เช็คยอดล็อค' ||
          text === 'เช็คยอดค้าง' ||
          text === 'เช็คยอดค่าเช่า' ||
          lower === 'check';

        const isRegister =
          text === 'ลงทะเบียน' ||
          text === 'ผูกบัญชี' ||
          text === 'ผูกเบอร์';

        if (isRegister) {
          if (!supabaseAdmin) {
            await replyLineMessage(replyToken, [{
              type: 'text',
              text: 'ระบบกำลังปรับปรุงการเชื่อมต่อ กรุณาลองใหม่ภายหลังค่ะ'
            }]);
            continue;
          }

          const { data: lineUser, error: userError } = await supabaseAdmin
            .from('line_users')
            .select('display_name')
            .eq('line_user_id', userId)
            .maybeSingle();

          if (userError) {
            console.error('[LINE Webhook] Error checking registration:', userError);
            await replyLineMessage(replyToken, [{
              type: 'text',
              text: 'ขออภัยค่ะ ระบบตรวจสอบข้อมูลไม่สำเร็จ กรุณาลองใหม่ภายหลังค่ะ'
            }]);
            continue;
          }

          const msg = lineUser
            ? buildFlexAlreadyRegistered(lineUser.display_name)
            : buildFlexUnregistered(liffUrl);
          if (newFlowEnabled) {
            msg.quickReply = buildCustomerQuickReply({ liffUrl });
          }
          await replyLineMessage(replyToken, [msg]);
          continue;
        }

        if (isCheckBalance) {
          if (!supabaseAdmin) {
            console.error('[LINE Webhook] SUPABASE_SERVICE_ROLE_KEY is not configured.');
            await replyLineMessage(replyToken, [{
              type: 'text',
              text: 'ระบบกำลังปรับปรุงการเชื่อมต่อ กรุณาลองใหม่ภายหลังค่ะ'
            }]);
            continue;
          }

          const { data: lineUser, error: userError } = await supabaseAdmin
            .from('line_users')
            .select('line_user_id, phone, display_name')
            .eq('line_user_id', userId)
            .maybeSingle();

          if (userError) {
            console.error('[LINE Webhook] Error reading linked account:', userError);
            await replyLineMessage(replyToken, [{
              type: 'text',
              text: 'ขออภัยค่ะ ระบบตรวจสอบข้อมูลไม่สำเร็จ กรุณาลองใหม่ภายหลังค่ะ'
            }]);
            continue;
          }

          if (!lineUser || !lineUser.phone) {
            await replyLineMessage(replyToken, [buildFlexUnregistered(liffUrl)]);
            continue;
          }

          // NEW PHASE 2 UNIFIED 3-CATEGORY EXPERIENCE (Test-Mode isolated to owner while LINE_TEST_MODE=true)
          if (newFlowEnabled) {
            const portfolio = await fetchUnifiedCustomerPortfolio(supabaseAdmin, lineUser.phone);
            const unifiedFlex = buildUnifiedBalanceFlexMessage({
              customerName: portfolio.customerName || lineUser.display_name,
              monthly: portfolio.monthly,
              rooms: portfolio.rooms,
              storage: portfolio.storage,
              liffUrl
            });

            if (!unifiedFlex) {
              await replyLineMessage(replyToken, [{
                type: 'text',
                text: `เรียนคุณ ${lineUser.display_name || 'ผู้ค้า'} 🙏\n\nบัญชีนี้ผูกกับเบอร์ ${lineUser.phone} แล้ว แต่ยังไม่พบรายการล็อครายเดือน ห้องเช่า หรือฝากของที่เปิดใช้งานอยู่ค่ะ สามารถกดเปิดศูนย์บริการร้านค้าด้านล่างเพื่อตรวจสอบหรือสลับเบอร์ทดสอบได้ค่ะ`,
                quickReply: buildCustomerQuickReply({ liffUrl })
              }]);
              continue;
            }

            await replyLineMessage(replyToken, [unifiedFlex]);
            continue;
          }

          // LEGACY FLOW FOR REAL CUSTOMERS (optimized with phone suffix filter instead of full table scan)
          const cleanPhone = normalizeThaiPhoneNumber(lineUser.phone);
          const tail4 = cleanPhone.slice(-4);
          const mid4 = cleanPhone.slice(-8, -4);
          const phonePattern = cleanPhone.length >= 8 ? `%${mid4}%${tail4}%` : `%${cleanPhone}%`;

          const { data: bookings, error: bError } = await supabaseAdmin
            .from('monthly_bookings')
            .select('id, booker_name, phone, stalls, booking_month, total_price, paid_amount, status, customer_type, timestamp, start_date, product, stall_details, selected_days')
            .ilike('phone', phonePattern)
            .neq('status', 'ยกเลิก')
            .limit(40);

          if (bError || !bookings) {
            console.error('[LINE Webhook] Error reading monthly contracts:', bError);
            await replyLineMessage(replyToken, [{
              type: 'text',
              text: 'ขออภัยค่ะ ระบบกำลังดึงข้อมูลเช่าล็อครายเดือน กรุณาลองใหม่อีกครั้งในอีกสักครู่ค่ะ'
            }]);
            continue;
          }

          const matchedContracts = bookings.filter(
            b => b.phone && normalizeThaiPhoneNumber(b.phone) === cleanPhone
          );

          const currentMonthKey = getBangkokCurrentMonthKey();
          const relevantContracts = matchedContracts
            .filter(contract => {
              if (contract.status === 'ยกเลิก' || contract.customer_type === 'Regular') return false;
              const total = Number(contract.total_price || 0);
              const paid = Number(contract.paid_amount || 0);
              const remaining = Math.max(0, total - paid);
              const monthKey = getBookingMonthKey(contract.booking_month);
              return remaining > 0 || (monthKey && monthKey >= currentMonthKey);
            })
            .sort((a, b) => getBookingMonthKey(b.booking_month).localeCompare(getBookingMonthKey(a.booking_month)));

          if (relevantContracts.length === 0) {
            await replyLineMessage(replyToken, [{
              type: 'text',
              text: `เรียนคุณ ${lineUser.display_name || 'ผู้ค้า'} 🙏\n\nบัญชีของท่านลงทะเบียนแล้ว แต่ยังไม่พบรายการเช่าล็อครายเดือนที่เปิดใช้งานหรือมียอดค้างชำระค่ะ หากข้อมูลไม่ถูกต้อง กรุณาติดต่อเจ้าหน้าที่ตลาด`
            }]);
            continue;
          }

          const customerName = relevantContracts[0]?.booker_name || lineUser.display_name;
          const flexMsg = buildFlexContractSummary({
            customerName,
            phone: lineUser.phone,
            contracts: relevantContracts,
            liffUrl
          });

          await replyLineMessage(replyToken, [flexMsg]);
          continue;
        }
      }
    }

    return NextResponse.json({ success: true });
  } catch (err) {
    console.error('[LINE Webhook Handler Error]', err);
    return NextResponse.json({ error: err.message }, { status: 500 });
  }
}

export async function GET() {
  return NextResponse.json({
    status: 'ok',
    message: 'LINE Official Account Webhook endpoint is running.',
    account: '@ladsawaivintage'
  });
}
