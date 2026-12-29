import type { Metadata } from 'next';
import { HistoryScreen } from './HistoryScreen';

export const metadata: Metadata = { title: 'Hands' };
export default function Page() {
  return <HistoryScreen />;
}
