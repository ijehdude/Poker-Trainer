'use client';

import { type ReactNode, useState } from 'react';
import { Dialog } from '@/components/ui/Dialog';

/**
 * Shared frame for Play and Drills. Wide screens show the cloth and the sheet
 * side by side; phones get the full cloth, with the sheet in a drawer behind
 * a one-line summary.
 */
export function Stage({
  top,
  table,
  dock,
  summary,
  sheet,
  sheetTitle = 'Coach',
}: {
  top?: ReactNode;
  table: ReactNode;
  dock: ReactNode;
  /** One line that opens the sheet on phones. */
  summary?: ReactNode;
  sheet: ReactNode;
  sheetTitle?: string;
}) {
  const [open, setOpen] = useState(false);
  return (
    <main id="main" className="flex min-h-0 flex-1 lg:grid lg:grid-cols-[minmax(0,1fr)_25.500rem]">
      <section
        className="flex min-h-0 min-w-0 flex-1 flex-col bg-cloth text-white"
        aria-label="Table"
      >
        {top}
        <div className="flex min-h-0 flex-1 flex-col short:flex-row">
          <div className="min-h-0 min-w-0 flex-1 px-2.5 pt-2.5 sm:px-6 sm:pt-5 short:pb-2.5 short:pt-1">
            {table}
          </div>
          <div className="safe-bottom shrink-0 space-y-2 px-2.5 pt-2 sm:px-6 sm:pb-5 short:flex short:w-80 short:flex-col short:justify-end short:px-3 short:pt-0">
            {summary && (
              <button
                type="button"
                onClick={() => setOpen(true)}
                className="mx-auto flex min-h-11 w-full max-w-xl items-center gap-2.5 rounded-lg bg-paper px-3 py-1.5 text-left text-ink lg:hidden"
              >
                <span className="flex min-w-0 flex-1 items-center gap-2.5 leading-tight">
                  {summary}
                </span>
                <span className="shrink-0 font-sign text-base font-bold text-move-raise">
                  Details
                </span>
              </button>
            )}
            {dock}
          </div>
        </div>
      </section>
      <aside
        className="hidden min-h-0 overflow-y-auto overscroll-contain bg-paper px-6 py-5 lg:block"
        aria-label={sheetTitle}
      >
        {sheet}
      </aside>
      <Dialog drawer open={open} onClose={() => setOpen(false)} title={sheetTitle}>
        {sheet}
      </Dialog>
    </main>
  );
}
