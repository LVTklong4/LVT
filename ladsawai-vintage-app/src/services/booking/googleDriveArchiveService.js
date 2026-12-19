import { supabase } from '@/lib/supabase';
import { formatBookingMonth } from '@/utils/thaiDateHelper';

/**
 * Archive a specific month into Google Drive / Google Sheets via GAS Webhook.
 */
export const archiveMonthToGoogleDrive = async ({ targetMonth, webhookUrl, purgeAfterArchive = false }) => {
  const monthThai = formatBookingMonth(targetMonth);

  // 1. Fetch Daily Bookings for target month (with pagination)
  const [yearStr, monthNumStr] = targetMonth.split('-');
  const lastDayNum = new Date(parseInt(yearStr, 10), parseInt(monthNumStr, 10), 0).getDate();
  const startDateIso = `${targetMonth}-01`;
  const endDateIso = `${targetMonth}-${String(lastDayNum).padStart(2, '0')}`;

  let monthDailyBookings = [];
  let fromB = 0;
  let hasMoreB = true;
  while (hasMoreB) {
    const { data, error } = await supabase
      .from('bookings')
      .select('*')
      .gte('date', startDateIso)
      .lte('date', endDateIso)
      .order('date', { ascending: true })
      .order('id', { ascending: true })
      .range(fromB, fromB + 999);
    if (error) throw error;
    if (data && data.length > 0) {
      monthDailyBookings.push(...data);
      fromB += 1000;
      if (data.length < 1000) hasMoreB = false;
    } else {
      hasMoreB = false;
    }
  }

  // 2. Fetch Monthly Bookings for target month
  const { data: monthMonthlyBookings, error: mmbErr } = await supabase
    .from('monthly_bookings')
    .select('*')
    .eq('booking_month', targetMonth);
  if (mmbErr) throw mmbErr;

  // 3. Fetch Transactions for target month
  const { data: monthTxns, error: mtxErr } = await supabase
    .from('transactions')
    .select('*')
    .gte('date', startDateIso)
    .lte('date', endDateIso)
    .order('date', { ascending: true });
  if (mtxErr) throw mtxErr;

  if (monthDailyBookings.length === 0 && (!monthMonthlyBookings || monthMonthlyBookings.length === 0) && (!monthTxns || monthTxns.length === 0)) {
    throw new Error(`ไม่พบข้อมูลในรอบเดือน ${monthThai} ที่จะทำการจัดเก็บ`);
  }

  // 4. Send Payload to Google Apps Script Webhook
  const payload = {
    folderId: '1kmBElcZAAX0UbQ61cI3fbgbJHHzi6eXu',
    monthStr: targetMonth,
    monthThai,
    dailyBookings: monthDailyBookings,
    monthlyBookings: monthMonthlyBookings || [],
    transactions: monthTxns || []
  };

  const response = await fetch(webhookUrl, {
    method: 'POST',
    headers: { 'Content-Type': 'text/plain;charset=utf-8' },
    body: JSON.stringify(payload)
  });

  const result = await response.json();
  if (!result.success) {
    throw new Error(result.error || 'Google Apps Script ส่งข้อผิดพลาดกลับมา');
  }

  // 5. If purge is requested, clean up daily bookings from Supabase
  let purgedCount = 0;
  if (purgeAfterArchive) {
    const { error: delErr, count: delCount } = await supabase
      .from('bookings')
      .delete({ count: 'exact' })
      .gte('date', startDateIso)
      .lte('date', endDateIso);
    if (delErr) throw delErr;
    purgedCount = delCount || monthDailyBookings.length;
  }

  return {
    result,
    monthThai,
    dailyCount: monthDailyBookings.length,
    monthlyCount: (monthMonthlyBookings || []).length,
    txnCount: (monthTxns || []).length,
    purgedCount
  };
};
