import ReceiptViewerClient from './ReceiptViewerClient';

const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL || 'https://vzdqdokpewvxeilggwjp.supabase.co';
const TOKEN_PATTERN = /^rcpt_[a-zA-Z0-9_-]{8,64}$/;

function buildReceiptImageUrl(token) {
  return `${SUPABASE_URL}/storage/v1/object/public/receipts/${token}.png`;
}

export async function generateMetadata({ params }) {
  const { token } = await params;
  const isValid = TOKEN_PATTERN.test(String(token || ''));
  const imageUrl = isValid ? buildReceiptImageUrl(token) : undefined;

  return {
    title: 'ใบเสร็จ / ใบแจ้งหนี้ | ตลาดนัดลาดสวายวินเทจ',
    description: 'เอกสารอิเล็กทรอนิกส์จากตลาดนัดลาดสวายวินเทจ',
    openGraph: {
      title: 'ใบเสร็จ / ใบแจ้งหนี้ | ตลาดนัดลาดสวายวินเทจ',
      description: 'แตะเพื่อเปิดดูและบันทึกเอกสารใบเสร็จเต็มใบ',
      type: 'website',
      ...(imageUrl ? { images: [{ url: imageUrl, alt: 'ใบเสร็จตลาดนัดลาดสวายวินเทจ' }] } : {})
    },
    twitter: {
      card: 'summary_large_image',
      title: 'ใบเสร็จ / ใบแจ้งหนี้ | ตลาดนัดลาดสวายวินเทจ',
      ...(imageUrl ? { images: [imageUrl] } : {})
    }
  };
}

export default async function ReceiptViewerPage({ params }) {
  const { token } = await params;
  const isValid = TOKEN_PATTERN.test(String(token || ''));
  const imageUrl = isValid ? buildReceiptImageUrl(token) : '';

  return <ReceiptViewerClient token={token} imageUrl={imageUrl} isValid={isValid} />;
}
