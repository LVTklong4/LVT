import { notFound } from 'next/navigation';
import BookingChoiceTest from './BookingChoiceTest';

export default function BookingChoiceTestPage() {
  if (process.env.NODE_ENV !== 'development') notFound();
  return <BookingChoiceTest />;
}
