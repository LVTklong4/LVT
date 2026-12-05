import { notFound } from 'next/navigation';
import DailyBookingTest from './DailyBookingTest';

export const dynamic = 'force-dynamic';

export default function DailyBookingTestPage() {
  if (process.env.NODE_ENV !== 'development') notFound();
  const chatUrl = process.env.LINE_CHAT_TEST_URL || '';
  const valid = /^https:\/\/chat\.line\.biz\/U[a-f0-9]{32}\/chat\/U[a-f0-9]{32}$/.test(chatUrl);
  // This dynamic server page snapshots request time once for matching SSR/hydration.
  // eslint-disable-next-line react-hooks/purity
  const initialNow = Date.now();
  const initialDate = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Bangkok', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date(initialNow));
  return <DailyBookingTest chatUrl={valid ? chatUrl : ''} initialDate={initialDate} initialNow={initialNow} />;
}
