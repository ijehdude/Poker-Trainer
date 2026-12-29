'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { type Action, type Hand, legal, potSize } from '@/engine/hand';
import { betTo, preflopRaiseTo } from '@/engine/policy';
import { Button, Key } from '@/components/ui/Button';
import { cn } from '@/lib/cn';

interface Preset {
  label: string;
  to: number;
}

/** Sensible sizes for the spot: multiples before the flop, pot shares after. */
export function presetsFor(hand: Hand, seatId: number): Preset[] {
  const { minTo, maxTo, opening } = legal(hand, seatId);
  const fit = (to: number) => Math.max(minTo, Math.min(maxTo, Math.round(to)));
  const list: Preset[] =
    hand.street === 'preflop' || !opening
      ? [2.5, 3, 4].map((x) => ({ label: `${x}×`, to: fit(hand.bet * x) }))
      : [
          { label: '⅓ pot', to: fit(potSize(hand) / 3) },
          { label: '⅔ pot', to: fit((potSize(hand) * 2) / 3) },
          { label: 'Pot', to: fit(potSize(hand)) },
        ];
  const seen = new Set<number>([maxTo]);
  return [...list.filter((p) => !seen.has(p.to) && seen.add(p.to)), { label: 'All in', to: maxTo }];
}

/** Ignore shortcuts while typing or while a dialog is open. */
export const typingOrBusy = (e: KeyboardEvent): boolean =>
  e.metaKey || e.ctrlKey || e.altKey ||
  (e.target instanceof HTMLElement && /^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName)) ||
  document.querySelector('dialog[open]') !== null; // prettier-ignore

export function ActionBar({ hand, onAct }: { hand: Hand; onAct: (action: Action) => void }) {
  const seatId = hand.toAct;
  const rules = useMemo(() => legal(hand, seatId), [hand, seatId]);
  const presets = useMemo(
    () => (rules.canRaise ? presetsFor(hand, seatId) : []),
    [hand, seatId, rules.canRaise],
  );
  const start =
    hand.street === 'preflop'
      ? preflopRaiseTo(hand, seatId)
      : rules.opening
        ? betTo(hand, seatId, 0.67)
        : (presets[1]?.to ?? rules.minTo);
  const [to, setTo] = useState(start);
  const amount = Math.max(rules.minTo, Math.min(rules.maxTo, to || 0));

  const nudge = useCallback(
    (by: number) =>
      setTo((t) => Math.max(rules.minTo, Math.min(rules.maxTo, (t || rules.minTo) + by))),
    [rules],
  );
  const passive = useCallback(
    () => onAct({ type: rules.canCheck ? 'check' : 'call' }),
    [onAct, rules],
  );
  const aggressive = useCallback(
    () => rules.canRaise && onAct({ type: rules.opening ? 'bet' : 'raise', to: amount }),
    [onAct, rules, amount],
  );

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (typingOrBusy(e) || e.repeat) return;
      const key = e.key.toLowerCase();
      if (key === 'f' && !rules.canCheck) onAct({ type: 'fold' });
      else if (key === 'c') passive();
      else if (key === 'r' || key === 'b') aggressive();
      else if (key === 'arrowup') nudge(hand.bb);
      else if (key === 'arrowdown') nudge(-hand.bb);
      else if (presets[Number(key) - 1]) setTo(presets[Number(key) - 1]!.to);
      else return;
      e.preventDefault();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [aggressive, hand.bb, nudge, onAct, passive, presets, rules.canCheck]);

  const allIn = amount === rules.maxTo;
  const word = rules.opening ? 'Bet' : 'Raise to';
  return (
    <div className="mx-auto w-full max-w-xl animate-rise space-y-2">
      {rules.canRaise && (
        <div className="flex items-stretch gap-1.5">
          <div className="flex min-w-0 flex-1 gap-1" role="group" aria-label="Bet size">
            {presets.map((p) => (
              <button
                key={p.label}
                type="button"
                aria-pressed={p.to === amount}
                onClick={() => setTo(p.to)}
                className={cn(
                  'min-h-11 min-w-0 flex-1 whitespace-nowrap rounded-lg px-1 font-sign text-base font-bold leading-none transition-colors',
                  p.to === amount
                    ? 'bg-white text-ink'
                    : 'bg-cloth-deep text-cloth-mist hover:text-white',
                )}
              >
                {p.label}
              </button>
            ))}
          </div>
          <div className="flex shrink-0 items-stretch rounded-lg bg-cloth-deep text-white">
            <Step label="Bet less" onClick={() => nudge(-hand.bb)}>
              −
            </Step>
            <input
              aria-label={`${word} amount`}
              inputMode="numeric"
              value={to || ''}
              onChange={(e) => setTo(Number(e.target.value.replace(/\D/g, '').slice(0, 5)))}
              onBlur={() => setTo(amount)}
              onKeyDown={(e) => e.key === 'Enter' && aggressive()}
              className="num w-10 bg-transparent text-center text-lg text-white"
            />
            <Step label="Bet more" onClick={() => nudge(hand.bb)}>
              +
            </Step>
          </div>
        </div>
      )}
      <div className="flex gap-2">
        {!rules.canCheck && (
          <Button
            look="onCloth"
            size="lg"
            className="flex-1 !px-2"
            onClick={() => onAct({ type: 'fold' })}
          >
            Fold <Key>F</Key>
          </Button>
        )}
        <Button look="plain" size="lg" className="flex-1 !px-2 !ring-0" onClick={passive}>
          {rules.canCheck ? 'Check' : `Call ${rules.toCall}`} <Key>C</Key>
        </Button>
        {rules.canRaise && (
          <Button look="chip" size="lg" className="flex-[1.25] !px-2" onClick={aggressive}>
            {allIn ? `All in ${amount}` : `${word} ${amount}`} <Key>R</Key>
          </Button>
        )}
      </div>
    </div>
  );
}

function Step({
  label,
  onClick,
  children,
}: {
  label: string;
  onClick: () => void;
  children: string;
}) {
  return (
    <button
      type="button"
      aria-label={label}
      onClick={onClick}
      className="w-9 rounded-lg font-sign text-2xl font-bold leading-none hover:bg-white/10"
    >
      {children}
    </button>
  );
}
