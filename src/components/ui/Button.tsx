import type { ButtonHTMLAttributes } from 'react';
import { cn } from '@/lib/cn';

type Look = 'chip' | 'cloth' | 'plain' | 'onCloth';

const LOOKS: Record<Look, string> = {
  /** The one thing to do next. */
  chip: 'bg-chip text-ink hover:bg-chip-press active:translate-y-px',
  cloth: 'bg-cloth text-white hover:bg-cloth-light active:translate-y-px',
  plain: 'bg-paper text-ink ring-1 ring-inset ring-rule hover:bg-sheet',
  onCloth:
    'bg-cloth-deep/70 text-white ring-1 ring-inset ring-white/25 hover:bg-cloth-deep active:translate-y-px',
};

export function buttonClass(
  look: Look = 'cloth',
  size: 'md' | 'lg' = 'md',
  extra?: string,
): string {
  return cn(
    'inline-flex select-none items-center justify-center gap-2 rounded-lg font-sign font-bold leading-none transition-colors disabled:opacity-45',
    size === 'lg' ? 'min-h-[3.25rem] px-5 text-xl' : 'min-h-11 px-4 text-lg',
    LOOKS[look],
    extra,
  );
}

export function Button({
  look,
  size,
  className,
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & { look?: Look; size?: 'md' | 'lg' }) {
  return <button type="button" className={buttonClass(look, size, className)} {...props} />;
}

/** Keyboard hint, only where there is likely to be a keyboard. */
export function Key({ children }: { children: string }) {
  return (
    <kbd className="hidden rounded border border-current px-1.5 py-0.5 font-sans text-[0.6875rem] font-semibold leading-none opacity-60 [@media(hover:hover)_and_(min-width:1024px)]:inline">
      {children}
    </kbd>
  );
}
