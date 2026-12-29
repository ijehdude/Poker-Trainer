import type { ReactNode } from 'react';
import { Header } from '@/components/site/Header';

/** Table screens fill the window exactly and never scroll as a page. */
export default function TableLayout({ children }: { children: ReactNode }) {
  return (
    <div className="flex h-dvh flex-col overflow-hidden bg-cloth">
      <Header />
      {children}
    </div>
  );
}
