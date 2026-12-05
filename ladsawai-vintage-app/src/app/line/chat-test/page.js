import { notFound } from 'next/navigation';
import ChatTest from './ChatTest';

export const dynamic = 'force-dynamic';

export default function ChatTestPage() {
  // Local prototype only: never publish a customer's chat address.
  if (process.env.NODE_ENV !== 'development') notFound();

  const chatUrl = process.env.LINE_CHAT_TEST_URL || '';
  const validUrl = /^https:\/\/chat\.line\.biz\/U[a-f0-9]{32}\/chat\/U[a-f0-9]{32}$/.test(chatUrl);

  return <ChatTest chatUrl={validUrl ? chatUrl : ''} />;
}
