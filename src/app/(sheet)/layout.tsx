import type { ReactNode } from 'react';
import { Header } from '@/components/site/Header';

export default function SheetLayout({ children }: { children: ReactNode }) {
  return (
    <div className="flex min-h-dvh flex-col">
      <Header />
      {children}
    </div>
  );
}
