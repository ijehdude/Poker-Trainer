'use client';

import { type ReactNode, useEffect, useId, useRef } from 'react';
import { cn } from '@/lib/cn';
import { CloseIcon } from './icons';

/**
 * Native <dialog>: the browser puts it above everything, traps focus, and
 * closes it on Escape, so no layout around it can ever clip it.
 */
export function Dialog({
  open,
  onClose,
  title,
  children,
  drawer = false,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  children: ReactNode;
  /** Slide up from the bottom edge instead of centering. */
  drawer?: boolean;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (open && !dialog.open) dialog.showModal();
    if (!open && dialog.open) dialog.close();
  }, [open]);

  return (
    <dialog
      ref={ref}
      aria-labelledby={titleId}
      onClose={onClose}
      onClick={(e) => e.target === ref.current && onClose()}
      className={cn(
        'max-h-[88dvh] w-full max-w-lg overflow-hidden bg-paper p-0 text-ink shadow-lift open:flex open:animate-drawer open:flex-col',
        drawer ? 'mx-auto mb-0 mt-auto rounded-t-2xl' : 'm-auto w-[calc(100%-1.5rem)] rounded-2xl',
      )}
    >
      {open && (
        <>
          <div className="flex shrink-0 items-center justify-between gap-4 border-b border-rule py-2 pl-5 pr-2">
            <h2 id={titleId} className="text-2xl">
              {title}
            </h2>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close"
              className="grid h-11 w-11 place-items-center rounded-lg text-ink-soft hover:bg-sheet"
            >
              <CloseIcon />
            </button>
          </div>
          <div className="safe-bottom min-h-0 flex-1 overflow-y-auto overscroll-contain px-5 pt-4">
            {children}
          </div>
        </>
      )}
    </dialog>
  );
}
