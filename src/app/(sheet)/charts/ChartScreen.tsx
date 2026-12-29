'use client';

import { useEffect, useState } from 'react';
import { percent, POSITION_NAMES } from '@/coach/explain';
import { RangeGrid } from '@/components/coach/RangeGrid';
import { ACTION_ORDER, type ChartMove, type ChartRequest } from '@/engine/charts';
import { CLASS_COMBOS, CLASS_NAMES, COMBO_COUNT } from '@/engine/combos';
import type { Position } from '@/engine/hand';
import { cn } from '@/lib/cn';
import { engine } from '@/lib/engine';

const share = (moves: readonly ChartMove[], move: ChartMove) =>
  moves.reduce((sum, m, i) => sum + (m === move ? CLASS_COMBOS[i]! : 0), 0) / COMBO_COUNT;

const OPENERS = ACTION_ORDER.slice(0, 5);

export function ChartScreen() {
  const [mode, setMode] = useState<'open' | 'defend'>('open');
  const [position, setPosition] = useState<Position>('BTN');
  const [opener, setOpener] = useState<Position>('CO');
  const [moves, setMoves] = useState<ChartMove[] | null>(null);
  const [failed, setFailed] = useState(false);

  const defenders = ACTION_ORDER.slice(ACTION_ORDER.indexOf(opener) + 1);
  const seat =
    mode === 'open'
      ? position === 'BB'
        ? 'SB'
        : position
      : defenders.includes(position)
        ? position
        : defenders[0]!;

  useEffect(() => {
    let current = true;
    const request: ChartRequest =
      mode === 'open'
        ? { kind: 'open', position: seat }
        : { kind: 'defend', position: seat, opener };
    setMoves(null);
    setFailed(false);
    engine.chart(request).then(
      (m) => current && setMoves(m),
      () => current && setFailed(true),
    );
    return () => {
      current = false;
    };
  }, [mode, opener, seat]);

  const list = (move: ChartMove) =>
    (moves ?? []).flatMap((m, i) => (m === move ? [CLASS_NAMES[i]!] : []));

  return (
    <main id="main" className="mx-auto w-full max-w-[70rem] flex-1 px-4 py-7 sm:px-8 lg:py-10">
      <h1 className="text-4xl">Starting hands</h1>
      <p className="mt-1 max-w-2xl text-ink-soft">
        These are the charts the coach grades you against, for stacks of 100 big blinds. Under the
        gun (UTG) only exists with six players; at your table the first seat is the hijack (HJ).
      </p>

      <div className="mt-6 grid gap-x-12 gap-y-6 lg:grid-cols-[17rem_minmax(0,36rem)]">
        <div className="space-y-5">
          <Picker
            label="Situation"
            value={mode}
            onPick={setMode}
            options={[
              ['open', 'Everyone folded'],
              ['defend', 'Someone raised'],
            ]}
          />
          {mode === 'defend' && (
            <Picker
              label="They raised from"
              value={opener}
              onPick={setOpener}
              options={OPENERS.map((p) => [p, p])}
            />
          )}
          <Picker
            label="You are"
            value={seat}
            onPick={setPosition}
            options={(mode === 'open' ? OPENERS : defenders).map((p) => [p, p])}
          />
          <p className="text-ink-soft">
            {mode === 'open'
              ? `${sentenceCase(POSITION_NAMES[seat])}: raise first in, or fold.`
              : `You are in ${POSITION_NAMES[seat]} against a raise to 2.5 big blinds from ${POSITION_NAMES[opener].replace('under', 'a player under')}.`}
          </p>
        </div>

        <div>
          {failed ? (
            <p className="rounded-xl bg-paper p-5 ring-1 ring-rule">
              This chart could not be worked out. Reload the page to try again.
            </p>
          ) : (
            <div className={cn('transition-opacity', !moves && 'opacity-40')} aria-busy={!moves}>
              <ul className="mb-3 flex flex-wrap gap-x-6 gap-y-1">
                {(mode === 'open'
                  ? (['raise', 'fold'] as const)
                  : (['raise', 'call', 'fold'] as const)
                ).map((m) => (
                  <li key={m} className="flex items-center gap-2">
                    <span
                      className={cn(
                        'h-4 w-4 rounded',
                        m === 'raise'
                          ? 'bg-move-raise'
                          : m === 'call'
                            ? 'bg-move-call'
                            : 'bg-move-fold ring-1 ring-inset ring-rule',
                      )}
                    />
                    <span className="capitalize">{m}</span>
                    <span className="num text-lg">{moves ? percent(share(moves, m)) : ''}</span>
                  </li>
                ))}
              </ul>
              <RangeGrid
                moves={moves ?? Array<ChartMove>(169).fill('fold')}
                label={`${mode === 'open' ? 'Opening' : 'Defending'} chart for ${POSITION_NAMES[seat]}`}
              />
              {moves && (
                <details className="mt-3 rounded-xl bg-paper px-4 ring-1 ring-rule">
                  <summary className="cursor-pointer py-3 font-semibold">Show as a list</summary>
                  <dl className="space-y-2 pb-4">
                    {(['raise', 'call'] as const)
                      .filter((m) => list(m).length > 0)
                      .map((m) => (
                        <div key={m}>
                          <dt className="font-semibold capitalize">{m}</dt>
                          <dd className="text-ink-soft">{list(m).join(', ')}</dd>
                        </div>
                      ))}
                  </dl>
                </details>
              )}
            </div>
          )}
        </div>
      </div>
    </main>
  );
}

const sentenceCase = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

function Picker<T extends string>({
  label,
  value,
  options,
  onPick,
}: {
  label: string;
  value: T;
  options: readonly (readonly [T, string])[];
  onPick: (v: T) => void;
}) {
  return (
    <div role="group" aria-label={label}>
      <p className="mb-1.5 font-semibold">{label}</p>
      <div className="flex gap-1">
        {options.map(([id, name]) => (
          <button
            key={id}
            type="button"
            aria-pressed={id === value}
            onClick={() => onPick(id)}
            className={cn(
              'min-h-11 min-w-0 flex-1 rounded-lg px-1.5 font-sign text-lg font-bold leading-tight',
              id === value
                ? 'bg-cloth text-white'
                : 'bg-paper ring-1 ring-inset ring-rule hover:bg-sheet',
            )}
          >
            {name}
          </button>
        ))}
      </div>
    </div>
  );
}
