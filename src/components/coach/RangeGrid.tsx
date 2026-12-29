'use client';

import { useState } from 'react';
import type { ChartMove } from '@/engine/charts';
import { CLASS_NAMES } from '@/engine/combos';
import { cn } from '@/lib/cn';

const MOVE_NAMES: Record<ChartMove, string> = { raise: 'Raise', call: 'Call', fold: 'Fold' };
const MOVE_FILL: Record<ChartMove, string> = {
  raise: 'bg-move-raise text-white',
  call: 'bg-move-call text-ink',
  fold: 'bg-move-fold text-ink-faint',
};

const likely = (level: number) =>
  level === 0
    ? 'never'
    : level <= 2
      ? 'rarely'
      : level <= 5
        ? 'sometimes'
        : level <= 7
          ? 'usually'
          : 'always';

/**
 * The 13×13 grid of starting hands. Pairs run down the diagonal, suited hands
 * sit above it, offsuit below. Shows either a chart or an opponent's range.
 */
export function RangeGrid({
  moves,
  levels,
  highlight,
  label,
}: {
  moves?: readonly ChartMove[];
  /** One digit per hand, 0–9: how often it is still in the range. */
  levels?: string;
  highlight?: number;
  label: string;
}) {
  const [focus, setFocus] = useState<number | null>(null);
  const shown = focus ?? highlight ?? null;
  const say = (i: number) =>
    moves ? MOVE_NAMES[moves[i]!].toLowerCase() : likely(Number(levels?.[i] ?? 0));
  return (
    <div>
      <div
        role="img"
        aria-label={label}
        className="grid grid-cols-[repeat(13,minmax(0,1fr))] gap-px"
        onPointerLeave={() => setFocus(null)}
      >
        {CLASS_NAMES.map((name, i) => {
          const level = Number(levels?.[i] ?? 0) / 9;
          return (
            <div
              key={name}
              onPointerEnter={() => setFocus(i)}
              onPointerDown={() => setFocus(i)}
              className={cn(
                'grid aspect-square place-items-center rounded-[2px] font-sign text-[clamp(0.5625rem,2.500vw,0.8125rem)] font-semibold leading-none',
                moves && MOVE_FILL[moves[i]!],
                !moves &&
                  (level > 0.45 ? 'text-white' : level > 0 ? 'text-ink' : 'text-ink-faint/70'),
                shown === i && 'outline outline-2 outline-offset-0 outline-ink',
              )}
              style={
                moves
                  ? undefined
                  : {
                      backgroundColor:
                        level > 0
                          ? `color-mix(in oklab, #1F55C4 ${Math.round(18 + 82 * level)}%, #E4E9F2)`
                          : '#E4E9F2',
                    }
              }
            >
              {name}
            </div>
          );
        })}
      </div>
      <p className="mt-2 min-h-6 text-[0.9375rem] text-ink-soft" aria-live="polite">
        {shown !== null ? (
          <>
            <b className="text-ink">{CLASS_NAMES[shown]}</b>{' '}
            {moves ? say(shown) : `is ${say(shown)} in this range`}
          </>
        ) : (
          'Point at a hand to read it. Suited hands are above the diagonal.'
        )}
      </p>
    </div>
  );
}
