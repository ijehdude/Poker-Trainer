import type { Metadata } from 'next';
import { StatsScreen } from './StatsScreen';

export const metadata: Metadata = { title: 'Stats' };
export default function Page() {
  return <StatsScreen />;
}
