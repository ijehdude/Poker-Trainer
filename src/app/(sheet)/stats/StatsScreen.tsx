'use client';

import Link from 'next/link';
import { type ReactNode, useEffect, useState } from 'react';
import { bigBlinds, percent } from '@/coach/explain';
import { useReady } from '@/components/site/Providers';
import { buttonClass } from '@/components/ui/Button';
import { STREETS } from '@/engine/hand';
import { type HandRecord, loadHands } from '@/lib/history';
import { computeStats, findLeaks, lossTrend } from '@/lib/stats';

export function StatsScreen() {
  const ready = useReady();
  const [hands, setHands] = useState<HandRecord[] | null>(null);
  useEffect(() => {
    if (ready) setHands(loadHands());
  }, [ready]);

  if (!hands) return <main id="main" className="flex-1" aria-busy />;
  if (hands.length === 0) {
    return (
      <main id="main" className="mx-auto w-full max-w-xl flex-1 px-4 py-16 text-center">
        <h1 className="text-4xl">Nothing to measure yet</h1>
        <p className="mb-6 mt-2 text-ink-soft">
          Play about 20 hands and your accuracy, habits, and most expensive mistakes will show up
          here.
        </p>
        <Link href="/play" className={buttonClass('chip', 'lg')}>
          Play a hand
        </Link>
      </main>
    );
  }

  const s = computeStats(hands);
  const leaks = findLeaks(hands);
  const trend = lossTrend(hands);
  const early = hands.length < 200;
  // Per-100 rates mean nothing over a handful of hands, so show totals first.
  const scale = hands.length < 100 ? hands.length / 100 : 1;
  const span = hands.length < 100 ? 'in total' : 'per 100 hands';

  return (
    <main
      id="main"
      className="mx-auto w-full max-w-[76rem] flex-1 space-y-12 px-4 py-7 sm:px-8 lg:py-10"
    >
      <section>
        <h1 className="text-4xl">Your game</h1>
        <p className="mt-1 text-ink-soft">
          Your last {s.hands} {s.hands === 1 ? 'hand' : 'hands'} and {s.decisions}{' '}
          {s.decisions === 1 ? 'decision' : 'decisions'}.
          {early && ' Results swing a lot in a sample this small; accuracy settles much sooner.'}
        </p>
        <dl className="mt-5 grid grid-cols-2 gap-x-6 gap-y-5 border-y border-rule py-5 lg:grid-cols-4">
          <Figure label="Right decisions" value={percent(s.accuracy)} note="best or close to it" />
          <Figure
            label="Given up to mistakes"
            value={bigBlinds(s.lossPer100 * scale)}
            note={span}
          />
          <Figure
            label="Result"
            value={`${s.per100 < 0 ? '−' : '+'}${bigBlinds(Math.abs(s.per100 * scale))}`}
            note={span}
          />
          <Figure
            label="Hands you play"
            value={percent(s.vpip)}
            note={`${percent(s.pfr)} raised. Solid players: 25%, 20%`}
          />
        </dl>
      </section>

      <section>
        <h2 className="text-3xl">What to work on</h2>
        {leaks.length === 0 ? (
          <p className="mt-2 text-ink-soft">
            No mistake has repeated yet. Patterns appear here once the same one happens twice.
          </p>
        ) : (
          <ol className="mt-3 divide-y divide-rule border-y border-rule">
            {leaks.slice(0, 5).map((l) => (
              <li
                key={l.id}
                className="grid gap-x-8 gap-y-2 py-4 sm:grid-cols-[minmax(0,1fr)_9rem_auto] sm:items-center"
              >
                <div>
                  <h3 className="text-xl">{l.title}</h3>
                  <p className="max-w-2xl text-ink-soft">{l.advice}</p>
                </div>
                <p>
                  <span className="num block text-2xl leading-tight">−{bigBlinds(l.cost)}</span>
                  <span className="text-[0.9375rem] text-ink-soft">
                    {l.count} of {l.spots} spots
                  </span>
                </p>
                <Link href={`/drills?c=${l.drill}`} className={buttonClass('cloth')}>
                  Practice
                </Link>
              </li>
            ))}
          </ol>
        )}
      </section>

      <div className="grid gap-12 lg:grid-cols-2">
        <section>
          <h2 className="text-3xl">Right decisions by street</h2>
          <table className="mt-3 w-full border-separate border-spacing-y-2">
            <tbody>
              {STREETS.map((street) => {
                const t = s.streets[street];
                const share = t.total > 0 ? t.right / t.total : 0;
                return (
                  <tr key={street} title={`${t.right} of ${t.total}`}>
                    <th scope="row" className="w-px pr-4 text-left font-normal capitalize">
                      {street}
                    </th>
                    <td>
                      <div
                        className="h-5 rounded-r bg-move-raise"
                        style={{ width: `${share * 100}%` }}
                      />
                    </td>
                    <td className="num w-px whitespace-nowrap pl-3 text-right text-lg">
                      {t.total > 0 ? percent(share) : 'none yet'}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </section>
        <section>
          <h2 className="text-3xl">Given up per hand</h2>
          <p className="text-ink-soft">In big blinds, oldest hands first. Lower is better.</p>
          {trend.length < 3 ? (
            <p className="mt-4">The line appears after about 15 hands.</p>
          ) : (
            <Trend points={trend} />
          )}
        </section>
      </div>
    </main>
  );
}

function Figure({ label, value, note }: { label: string; value: ReactNode; note: string }) {
  return (
    <div>
      <dt className="text-ink-soft">{label}</dt>
      <dd>
        <span className="font-sign text-4xl font-extrabold leading-tight">{value}</span>
        <span className="block text-[0.9375rem] text-ink-soft">{note}</span>
      </dd>
    </div>
  );
}

function Trend({ points }: { points: { hands: number; loss: number }[] }) {
  const [at, setAt] = useState<number | null>(null);
  const peak = Math.max(...points.map((p) => p.loss), 0.1);
  const step = [0.1, 0.2, 0.5, 1, 2, 5, 10].find((x) => peak / x <= 4) ?? 20;
  const top = Math.ceil(peak / step) * step;
  const x = (i: number) => (i / (points.length - 1)) * 100;
  const y = (loss: number) => 100 - (loss / top) * 100;
  const last = points.length - 1;
  const from = (i: number) => (i === 0 ? 1 : points[i - 1]!.hands + 1);
  const marked = at ?? last;
  return (
    <figure className="mt-4">
      <div className="relative ml-9 mr-3 h-44" onPointerLeave={() => setAt(null)}>
        {Array.from({ length: Math.round(top / step) + 1 }, (_, i) => i * step).map((v) => (
          <div
            key={v}
            className="absolute inset-x-0 border-t border-rule"
            style={{ top: `${y(v)}%` }}
          >
            <span className="absolute -left-9 -translate-y-1/2 text-sm text-ink-soft">
              {+v.toFixed(1)}
            </span>
          </div>
        ))}
        <svg
          viewBox="0 0 100 100"
          preserveAspectRatio="none"
          className="absolute inset-0 h-full w-full overflow-visible"
          role="img"
          aria-label={`From ${points[0]!.loss.toFixed(2)} to ${points[last]!.loss.toFixed(2)} big blinds per hand`}
        >
          <polyline
            points={points.map((p, i) => `${x(i)},${y(p.loss)}`).join(' ')}
            fill="none"
            stroke="#1F55C4"
            strokeWidth="2"
            strokeLinejoin="round"
            strokeLinecap="round"
            vectorEffect="non-scaling-stroke"
          />
        </svg>
        {at !== null && (
          <div className="absolute inset-y-0 w-px bg-ink-faint" style={{ left: `${x(at)}%` }} />
        )}
        <span
          className="pointer-events-none absolute h-3 w-3 -translate-x-1/2 -translate-y-1/2 rounded-full bg-move-raise ring-2 ring-sheet"
          style={{ left: `${x(marked)}%`, top: `${y(points[marked]!.loss)}%` }}
        />
        <div className="absolute inset-0 flex">
          {points.map((p, i) => (
            <button
              key={i}
              type="button"
              className="h-full flex-1 focus-visible:outline-offset-[-3px]"
              onPointerEnter={() => setAt(i)}
              onFocus={() => setAt(i)}
              onBlur={() => setAt(null)}
              aria-label={`Hands ${from(i)} to ${p.hands}: ${p.loss.toFixed(2)} big blinds per hand`}
            />
          ))}
        </div>
      </div>
      <figcaption className="ml-9 mt-3" aria-live="polite">
        <b className="num text-xl">{points[marked]!.loss.toFixed(2)}bb</b>{' '}
        <span className="text-ink-soft">
          per hand, hands {from(marked)} to {points[marked]!.hands}
        </span>
      </figcaption>
      <details className="ml-9 mt-1 text-ink-soft">
        <summary className="cursor-pointer py-1.5">Show as a table</summary>
        <table className="text-left">
          <tbody>
            {points.map((p, i) => (
              <tr key={i}>
                <th scope="row" className="pr-6 font-normal">
                  Hands {from(i)} to {p.hands}
                </th>
                <td className="num">{p.loss.toFixed(2)}bb</td>
              </tr>
            ))}
          </tbody>
        </table>
      </details>
    </figure>
  );
}
