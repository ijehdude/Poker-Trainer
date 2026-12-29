import type { Verdict } from '@/engine/analyze';
import { cn } from '@/lib/cn';

export const VERDICT_NAMES: Record<Verdict, string> = {
  best: 'Best',
  good: 'Good',
  inaccurate: 'Inaccurate',
  mistake: 'Mistake',
  blunder: 'Blunder',
};
const GLYPHS: Record<Verdict, string> = {
  best: '★',
  good: '✓',
  inaccurate: '~',
  mistake: '!',
  blunder: '✕',
};
const FILL: Record<Verdict, string> = {
  best: 'bg-verdict-best',
  good: 'bg-verdict-good',
  inaccurate: 'bg-verdict-inaccurate',
  mistake: 'bg-verdict-mistake',
  blunder: 'bg-verdict-blunder',
};

/** Shape and word as well as color, so it never depends on color vision. */
export function VerdictBadge({ verdict, small = false }: { verdict: Verdict; small?: boolean }) {
  return (
    <span
      className={cn(
        'inline-flex shrink-0 items-center justify-center gap-1.5 rounded-md font-sign font-bold leading-none text-white',
        FILL[verdict],
        small ? 'h-6 w-6 text-sm' : 'h-8 px-2.5 text-lg',
      )}
      title={small ? VERDICT_NAMES[verdict] : undefined}
    >
      <span aria-hidden className="font-sans text-[0.85em]">
        {GLYPHS[verdict]}
      </span>
      <span className={small ? 'sr-only' : undefined}>{VERDICT_NAMES[verdict]}</span>
    </span>
  );
}
