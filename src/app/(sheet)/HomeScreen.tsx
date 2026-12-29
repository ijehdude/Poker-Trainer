'use client';

import Link from 'next/link';
import { useEffect, useMemo, useRef, useState } from 'react';
import { bigBlinds, percent } from '@/coach/explain';
import { Review } from '@/components/coach/Review';
import { useReady } from '@/components/site/Providers';
import { Table } from '@/components/table/Table';
import { Button, buttonClass } from '@/components/ui/Button';
import { ArrowIcon } from '@/components/ui/icons';
import { analyze, type Analysis, type Grade, grade, publicView } from '@/engine/analyze';
import { DRILLS } from '@/engine/drills';
import type { Action } from '@/engine/hand';
import { buildSpot } from '@/engine/setup';
import { loadHands } from '@/lib/history';
import { computeStats, findLeaks, type Leak, type Stats } from '@/lib/stats';
import { useDrills } from '@/store/drills';
import { useTable } from '@/store/table';

/** The hand on the front page: looks playable, and most people play it. */
const SPOT = {
  position: 'BTN' as const,
  cards: 'Ks9d',
  styles: ['station', 'tag', 'nit', 'lag'] as ('station' | 'tag' | 'nit' | 'lag')[],
  names: ['Penny', 'Sterling', 'Vault', 'Riot'],
  actions: ['fold', 'fold', { type: 'raise', to: 5 }, 'fold', { type: 'raise', to: 18 }] as (
    | Action
    | Action['type']
  )[],
};
const CHOICES: { label: string; action: Action }[] = [
  { label: 'Fold', action: { type: 'fold' } },
  { label: 'Call 13', action: { type: 'call' } },
  { label: 'Raise to 41', action: { type: 'raise', to: 41 } },
];

export function HomeScreen() {
  const ready = useReady();
  const spot = useMemo(() => buildSpot(SPOT), []);
  const [result, setResult] = useState<{ analysis: Analysis; grade: Grade } | null>(null);
  const table = useTable();
  const { progress } = useDrills();
  const answer = useRef<HTMLElement>(null);
  const [record, setRecord] = useState<{ stats: Stats; leak: Leak | undefined } | null>(null);

  useEffect(() => {
    if (!ready) return;
    const hands = loadHands();
    setRecord({ stats: computeStats(hands), leak: findLeaks(hands)[0] });
  }, [ready]);

  // On a phone the answer opens below the fold, so bring it into view.
  useEffect(() => {
    if (result) answer.current?.scrollIntoView({ block: 'start', behavior: 'smooth' });
  }, [result]);

  const choose = (action: Action) => {
    const analysis = analyze({
      hand: publicView(spot.hand, 0),
      hero: 0,
      ranges: spot.ranges,
      chosen: action,
    });
    setResult({ analysis, grade: grade(analysis, action) });
  };

  const seated = ready && table.status === 'playing';
  const stats = record?.stats;

  return (
    <main id="main" className="flex-1">
      <section className="bg-cloth text-white">
        <div className="mx-auto grid max-w-[80rem] gap-x-12 gap-y-6 px-4 pb-8 pt-7 sm:px-8 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)] lg:items-center lg:pb-14 lg:pt-12">
          <div className="space-y-5">
            <h1 className="text-[clamp(2.5rem,6.5vw,4.5rem)] leading-[0.95]">
              You raise. They raise back. Now what?
            </h1>
            <p className="max-w-[34rem] text-xl leading-snug text-cloth-mist">
              Poker Trainer deals you real decisions, then shows what each option was worth and
              which hands your opponent was likely to have. Try this one.
            </p>
            <div className="hidden lg:block">
              <Choices done={result !== null} onChoose={choose} />
            </div>
          </div>
          <div className="h-[27rem]">
            <Table hand={spot.hand} />
          </div>
          <div className="lg:hidden">
            <Choices done={result !== null} onChoose={choose} />
          </div>
        </div>
      </section>

      {result && (
        <section ref={answer} className="scroll-mt-2 bg-paper">
          <div className="mx-auto max-w-2xl animate-rise px-4 py-8 sm:px-8">
            <Review analysis={result.analysis} grade={result.grade} ask={false} />
            <Link href="/play" className={buttonClass('chip', 'lg', 'mt-6 w-full')}>
              Play a full table <ArrowIcon />
            </Link>
          </div>
        </section>
      )}

      <div className="mx-auto grid max-w-[80rem] gap-10 px-4 py-10 sm:px-8 lg:grid-cols-2 lg:gap-16 lg:py-14">
        <section className="space-y-4">
          <h2 className="text-3xl">{seated ? 'Your table' : 'Your game'}</h2>
          {seated && (
            <Link
              href="/play"
              className="flex items-center justify-between gap-4 rounded-xl bg-cloth px-5 py-4 text-white hover:bg-cloth-light"
            >
              <span>
                <span className="block font-sign text-xl font-bold">Take your seat</span>
                <span className="text-cloth-mist">
                  {table.players[0]!.stack} chips after {table.handsPlayed}{' '}
                  {table.handsPlayed === 1 ? 'hand' : 'hands'}
                </span>
              </span>
              <ArrowIcon />
            </Link>
          )}
          {stats && stats.hands > 0 ? (
            <>
              <p>
                You have played <b>{stats.hands}</b> {stats.hands === 1 ? 'hand' : 'hands'} and got{' '}
                <b>{percent(stats.accuracy)}</b> of your decisions right.
              </p>
              {record.leak ? (
                <div className="rounded-xl bg-paper p-5 ring-1 ring-rule">
                  <p className="text-ink-soft">
                    Costing you the most: {bigBlinds(record.leak.cost)} so far
                  </p>
                  <h3 className="mt-0.5 text-2xl">{record.leak.title}</h3>
                  <p className="mt-1.5">{record.leak.advice}</p>
                  <Link
                    href={`/drills?c=${record.leak.drill}`}
                    className={buttonClass('cloth', 'md', 'mt-4')}
                  >
                    Practice this
                  </Link>
                </div>
              ) : (
                <p className="text-ink-soft">
                  No repeated mistakes yet. They show up here once a pattern forms.
                </p>
              )}
            </>
          ) : (
            <p className="text-ink-soft">
              Play a few hands and your results, habits, and most expensive mistakes appear here.
              Everything stays in this browser.
            </p>
          )}
          {!seated && (
            <Link href="/play" className={buttonClass('chip', 'lg')}>
              Pick your opponents <ArrowIcon />
            </Link>
          )}
        </section>

        <section className="space-y-4">
          <h2 className="text-3xl">Drills</h2>
          <ul className="divide-y divide-rule border-y border-rule">
            {DRILLS.map((d) => {
              const p = ready ? progress[d.id] : undefined;
              return (
                <li key={d.id}>
                  <Link
                    href={`/drills?c=${d.id}`}
                    className="group flex items-center justify-between gap-4 py-3"
                  >
                    <span>
                      <span className="block font-sign text-xl font-bold leading-tight group-hover:text-move-raise">
                        {d.name}
                      </span>
                      <span className="text-ink-soft">{d.blurb}</span>
                    </span>
                    <span className="shrink-0 text-right">
                      {p ? (
                        <span className="num text-xl">{percent(p.correct / p.attempts)}</span>
                      ) : (
                        <span className="text-ink-faint">
                          <ArrowIcon />
                        </span>
                      )}
                    </span>
                  </Link>
                </li>
              );
            })}
          </ul>
        </section>
      </div>
      <footer className="mx-auto max-w-[80rem] px-4 pb-8 text-[0.9375rem] text-ink-soft sm:px-8">
        The coach estimates opponents’ hands and future betting, so treat its advice as strong
        guidance and not as solver output. No real money is involved.
      </footer>
    </main>
  );
}

function Choices({ done, onChoose }: { done: boolean; onChoose: (a: Action) => void }) {
  return (
    <div className="flex max-w-xl gap-2">
      {CHOICES.map((c) => (
        <Button
          key={c.label}
          look={done ? 'onCloth' : 'plain'}
          size="lg"
          className="flex-1 whitespace-nowrap !px-2 !ring-0"
          onClick={() => onChoose(c.action)}
        >
          {c.label}
        </Button>
      ))}
    </div>
  );
}
