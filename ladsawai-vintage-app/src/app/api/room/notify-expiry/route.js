import { NextResponse } from 'next/server';
import { getSupabaseAdmin } from '@/lib/supabaseAdmin';
import { supabase } from '@/lib/supabase';
import { requireStaffApiAuth } from '@/lib/serverAuth';
import { pushLineMessage, normalizeThaiPhoneNumber } from '@/services/line/lineService';
import { formatThaiDate } from '@/services/room/roomContractExpiryService';

function getClient() {
  return getSupabaseAdmin() || supabase;
}

function buildFlexContractExpiry({ tenantName, roomNo, contractNo, endDate, daysRemaining, milestoneDays }) {
  const isExpired = daysRemaining <= 0;
  const endDateThai = formatThaiDate(endDate, { fullMonth: true });
  const headerColor = isExpired || daysRemaining <= 7 ? '#B91C1C' : daysRemaining <= 20 ? '#C2410C' : '#6D28D9';
  const statusBadge =
    daysRemaining < 0
      ? `เกินกำหนดสัญญาแล้ว ${Math.abs(daysRemaining)} วัน`
      : daysRemaining === 0
      ? 'ครบกำหนดสัญญาวันนี้'
      : `คงเหลืออีก ${daysRemaining} วัน (ระยะแจ้งเตือน ${milestoneDays} วัน)`;

  return {
    type: 'flex',
    altText: `แจ้งเตือนสัญญาเช่าห้อง ${roomNo} (${statusBadge})`,
    contents: {
      type: 'bubble',
      header: {
        type: 'box',
        layout: 'vertical',
        backgroundColor: headerColor,
        paddingAll: '16px',
        contents: [
          {
            type: 'text',
            text: isExpired ? 'แจ้งเตือนสัญญาเช่าครบกำหนด' : 'แจ้งเตือนสัญญาเช่าใกล้หมดอายุ',
            weight: 'bold',
            size: 'md',
            color: '#FFFFFF'
          },
          {
            type: 'text',
            text: `ตลาดนัดลาดสวายวินเทจ · ห้อง ${roomNo || '-'}`,
            size: 'xs',
            color: '#F3E8FF',
            margin: 'xs'
          }
        ]
      },
      body: {
        type: 'box',
        layout: 'vertical',
        spacing: 'md',
        paddingAll: '16px',
        contents: [
          {
            type: 'text',
            text: `เรียนคุณ ${tenantName || 'ผู้เช่า'}`,
            weight: 'bold',
            size: 'sm',
            color: '#1F2937'
          },
          {
            type: 'box',
            layout: 'vertical',
            backgroundColor: isExpired || daysRemaining <= 7 ? '#FEF2F2' : '#FFFBEB',
            cornerRadius: '8px',
            paddingAll: '12px',
            contents: [
              {
                type: 'text',
                text: statusBadge,
                weight: 'bold',
                size: 'sm',
                color: isExpired || daysRemaining <= 7 ? '#B91C1C' : '#B45309',
                wrap: true
              }
            ]
          },
          {
            type: 'box',
            layout: 'vertical',
            spacing: 'xs',
            contents: [
              {
                type: 'box',
                layout: 'baseline',
                contents: [
                  { type: 'text', text: 'เลขที่สัญญา', size: 'xs', color: '#6B7280', flex: 3 },
                  { type: 'text', text: String(contractNo || '-'), size: 'xs', weight: 'bold', color: '#111827', flex: 5, align: 'end' }
                ]
              },
              {
                type: 'box',
                layout: 'baseline',
                contents: [
                  { type: 'text', text: 'ห้องเช่า', size: 'xs', color: '#6B7280', flex: 3 },
                  { type: 'text', text: String(roomNo || '-'), size: 'xs', weight: 'bold', color: '#111827', flex: 5, align: 'end' }
                ]
              },
              {
                type: 'box',
                layout: 'baseline',
                contents: [
                  { type: 'text', text: 'วันสิ้นสุดสัญญา', size: 'xs', color: '#6B7280', flex: 3 },
                  { type: 'text', text: endDateThai, size: 'xs', weight: 'bold', color: '#B91C1C', flex: 5, align: 'end' }
                ]
              }
            ]
          },
          {
            type: 'text',
            text: 'หากประสงค์ต่อสัญญาเช่า หรือแจ้งย้ายออก กรุณาติดต่อสำนักงานตลาดนัดล่วงหน้าครับ',
            size: 'xs',
            color: '#4B5563',
            wrap: true
          }
        ]
      },
      footer: {
        type: 'box',
        layout: 'vertical',
        paddingAll: '12px',
        contents: [
          {
            type: 'text',
            text: 'ติดต่อเจ้าหน้าที่ โทร. 092-869-7774',
            size: 'xs',
            color: '#6D28D9',
            weight: 'bold',
            align: 'center'
          }
        ]
      }
    }
  };
}

export async function POST(req) {
  try {
    const auth = await requireStaffApiAuth(req);
    if (auth.error) return auth.error;

    const body = await req.json();
    const {
      contractId,
      roomId,
      roomNo,
      contractNo,
      tenantName,
      phone,
      endDate,
      daysRemaining,
      milestoneDays
    } = body || {};

    const cleanPhone = normalizeThaiPhoneNumber(phone || '');
    if (!cleanPhone) {
      return NextResponse.json(
        { success: false, status: 'INVALID_PHONE', error: 'ไม่พบเบอร์โทรศัพท์ของผู้เช่า' },
        { status: 400 }
      );
    }

    const client = getClient();
    const { data: lineUsers, error: userErr } = await client
      .from('line_users')
      .select('line_user_id, phone, display_name');

    if (userErr) {
      return NextResponse.json(
        { success: false, status: 'FAILED', error: `ดึงรายชื่อ LINE ไม่สำเร็จ: ${userErr.message}` },
        { status: 500 }
      );
    }

    const matchedUser = (lineUsers || []).find((u) => {
      const reg = normalizeThaiPhoneNumber(u.phone || '');
      if (!reg) return false;
      return reg === cleanPhone || reg.endsWith(cleanPhone) || cleanPhone.endsWith(reg);
    });

    if (!matchedUser?.line_user_id) {
      return NextResponse.json({
        success: false,
        status: 'UNREGISTERED',
        error: 'ผู้เช่ายังไม่ได้ผูกบัญชี LINE กับเบอร์นี้ สามารถกด "คัดลอกข้อความ" เพื่อส่งในแชท LINE OA ได้ทันที'
      });
    }

    const flexMsg = buildFlexContractExpiry({
      tenantName: tenantName || matchedUser.display_name,
      roomNo,
      contractNo,
      endDate,
      daysRemaining: Number(daysRemaining ?? 0),
      milestoneDays: Number(milestoneDays ?? 0)
    });

    const sendRes = await pushLineMessage(matchedUser.line_user_id, flexMsg);
    if (!sendRes?.success) {
      return NextResponse.json(
        { success: false, status: 'FAILED', error: sendRes?.error || 'ส่งข้อความ LINE ไม่สำเร็จ' },
        { status: 502 }
      );
    }

    // Best-effort log to room_contract_alert_logs if table exists
    if (contractId && milestoneDays !== undefined && milestoneDays !== null) {
      try {
        await client.from('room_contract_alert_logs').upsert(
          [{
            contract_id: contractId,
            room_id: roomId || null,
            milestone_days: Number(milestoneDays),
            channel: 'line',
            notified_by: auth.admin?.name || auth.user?.email || 'Admin',
            note: `ส่งแจ้งเตือนผ่าน LINE อัตโนมัติ (เหลือ ${daysRemaining} วัน)`,
            notified_at: new Date().toISOString()
          }],
          { onConflict: 'contract_id,milestone_days' }
        );
      } catch {
        // Table may not be migrated yet; sending LINE still succeeded
      }
    }

    return NextResponse.json({
      success: true,
      status: 'SENT',
      message: `ส่งแจ้งเตือนผ่าน LINE ให้คุณ ${tenantName || ''} (ห้อง ${roomNo}) เรียบร้อยแล้ว`
    });
  } catch (err) {
    return NextResponse.json(
      { success: false, status: 'FAILED', error: err?.message || 'เกิดข้อผิดพลาดในการส่งแจ้งเตือน LINE' },
      { status: 500 }
    );
  }
}
