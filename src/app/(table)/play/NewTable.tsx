'use client';

import { useState } from 'react';
import { Button } from '@/components/ui/Button';
import { STYLE_IDS, STYLES, type StyleId } from '@/engine/policy';
import { useSettings } from '@/store/settings';

const STACKS = [40, 100, 200];

/** Choose who to play against. The mix of habits is what makes practice useful. */
export function NewTable({ onStart }: { onStart: (styles: StyleId[], stackBB: number) => void }) {
  const settings = useSettings();
  const [styles, setStyles] = useState(settings.tableStyles);
  const [stack, setStack] = useState(settings.startingStackBB);
  return (
    <form
      className="space-y-4"
      onSubmit={(e) => {
        e.preventDefault();
        settings.update({ tableStyles: styles, startingStackBB: stack });
        onStart(styles, stack);
      }}
    >
      <ul className="divide-y divide-rule">
        {styles.map((style, i) => (
          <li key={i} className="flex items-center justify-between gap-4 py-2.5">
            <p className="text-[0.9375rem] leading-snug text-ink-soft">{STYLES[style].blurb}</p>
            <select
              aria-label={`Opponent ${i + 1}`}
              className="select"
              value={style}
              onChange={(e) =>
                setStyles(styles.map((s, j) => (j === i ? (e.target.value as StyleId) : s)))
              }
            >
              {STYLE_IDS.map((id) => (
                <option key={id} value={id}>
                  {STYLES[id].name}
                </option>
              ))}
            </select>
          </li>
        ))}
      </ul>
      <fieldset>
        <legend className="mb-1.5 font-semibold">Starting chips</legend>
        <div className="grid grid-cols-3 gap-2">
          {STACKS.map((bb) => (
            <label
              key={bb}
              className="grid min-h-11 cursor-pointer place-items-center rounded-lg font-sign text-lg font-bold ring-1 ring-inset ring-rule has-[:checked]:bg-cloth has-[:checked]:text-white has-[:focus-visible]:outline has-[:focus-visible]:outline-[3px] has-[:focus-visible]:outline-chip"
            >
              <input
                type="radio"
                name="stack"
                className="sr-only"
                checked={stack === bb}
                onChange={() => setStack(bb)}
              />
              {bb * 2}
            </label>
          ))}
        </div>
        <p className="mt-1.5 text-[0.9375rem] text-ink-soft">
          Blinds are 1 and 2, so 200 chips is the standard 100 big blinds.
        </p>
      </fieldset>
      <Button type="submit" look="chip" size="lg" className="w-full">
        Deal me in
      </Button>
    </form>
  );
}
