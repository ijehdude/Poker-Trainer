import type { Metadata } from 'next';
import { ChartScreen } from './ChartScreen';

export const metadata: Metadata = { title: 'Starting hand charts' };
export default function Page() {
  return <ChartScreen />;
}
