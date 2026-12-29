import type { Metadata } from 'next';
import { Suspense } from 'react';
import { DrillScreen } from './DrillScreen';

export const metadata: Metadata = { title: 'Drills' };
export default function Page() {
  return (
    <Suspense>
      <DrillScreen />
    </Suspense>
  );
}
