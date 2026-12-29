import type { Metadata } from 'next';
import { PlayScreen } from './PlayScreen';

export const metadata: Metadata = { title: 'Play' };
export default function Page() {
  return <PlayScreen />;
}
