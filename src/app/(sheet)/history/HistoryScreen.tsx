'use client';

import Link from 'next/link';
import { useEffect, useMemo, useState } from 'react';
import { bigBlinds } from '@/coach/explain';
import { Review } from '@/components/coach/Review';
import { VerdictBadge } from '@/components/coach/Verdict';
import { useReady } from '@/components/site/Providers';
import { PlayingCard } from '@/components/table/PlayingCard';
import { Table } from '@/components/table/Table';
import { Button, buttonClass } from '@/components/ui/Button';
import { ArrowIcon } from '@/components/ui/icons';
import { VERDICTS } from '@/engine/analyze';
import { cn } from '@/lib/cn';
import { type HandRecord, loadHands, replay } from '@/lib/history';
import { sentence } from '@/lib/story';

type Filter = 'all' | 'mistakes';

const worst = (h: HandRecord) =>
  h.decisions.reduce(
    (w, d) => (VERDICTS.indexOf(d.verdict) > VERDICTS.indexOf(w) ? d.verdict : w),
    VERDICTS[0]!,
  );
export const signed = (x: number) =>
  Math.abs(x) < 0.05 ? '0bb' : `${x > 0 ? '+' : '−'}${bigBlinds(Math.abs(x))}`;

export function HistoryScreen() {
  const ready = useReady();
  const [hands, setHands] = useState<HandRecord[] | null>(null);
  const [filter, setFilter] = useState<Filter>('all');
  const [openId, setOpenId] = useState<string | null>(null);

  useEffect(() => {
    if (ready) setHands(loadHands());
  }, [ready]);

  const shown = useMemo(
    () => (hands ?? []).filter((h) => filter === 'all' || VERDICTS.indexOf(worst(h)) >= 2),
    [filter, hands],
  );
  const open = shown.find((h) => h.id === openId) ?? null;

  if (!hands) return <main id="main" className="flex-1" aria-busy />;
  if (hands.length === 0) {
    return (
      <main id="main" className="mx-auto w-full max-w-xl flex-1 px-4 py-16 text-center">
        <h1 className="text-4xl">No hands yet</h1>
        <p className="mb-6 mt-2 text-ink-soft">
          Every hand you play is saved here, so you can step through it again with the coach.
        </p>
        <Link href="/play" className={buttonClass('chip', 'lg')}>
          Play a hand
        </Link>
      </main>
    );
  }

  return (
    <main
      id="main"
      className="mx-auto grid w-full max-w-[90rem] flex-1 gap-8 px-4 py-7 sm:px-8 lg:grid-cols-[24rem_minmax(0,1fr)]"
    >
      <div className={cn(open && 'hidden lg:block')}>
        <h1 className="text-4xl">Hands</h1>
        <div className="mt-3 flex gap-1" role="group" aria-label="Filter">
          {(
            [
              ['all', 'All'],
              ['mistakes', 'With mistakes'],
            ] as const
          ).map(([id, name]) => (
            <button
              key={id}
              type="button"
              aria-pressed={filter === id}
              onClick={() => setFilter(id)}
              className={cn(
                'min-h-10 rounded-lg px-3 font-semibold',
                filter === id ? 'bg-cloth text-white' : 'hover:bg-rule',
              )}
            >
              {name}
            </button>
          ))}
        </div>
        {shown.length === 0 && (
          <p className="mt-6 text-ink-soft">No hands with mistakes. Nicely played.</p>
        )}
        <ul className="mt-3 divide-y divide-rule border-y border-rule">
          {shown.map((h) => {
            const [a, b] = heroCards(h);
            return (
              <li key={h.id}>
                <button
                  type="button"
                  aria-current={h.id === open?.id}
                  onClick={() => {
                    setOpenId(h.id);
                    window.scrollTo({ top: 0 });
                  }}
                  className={cn(
                    'flex w-full items-center gap-3 px-2 py-2.5 text-left',
                    h.id === open?.id ? 'bg-paper' : 'hover:bg-paper',
                  )}
                >
                  <span className="flex gap-1">
                    <PlayingCard card={a} width="1.9rem" className="!animate-none" />
                    <PlayingCard card={b} width="1.9rem" className="!animate-none" />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block font-semibold">Hand {h.number}</span>
                    <span className="text-[0.9375rem] text-ink-soft">
                      {new Date(h.at).toLocaleDateString(undefined, {
                        day: 'numeric',
                        month: 'short',
                      })}
                      , {h.decisions.length} {h.decisions.length === 1 ? 'decision' : 'decisions'}
                    </span>
                  </span>
                  <span className="num text-xl">{signed(h.net)}</span>
                  {h.decisions.length > 0 ? (
                    <VerdictBadge small verdict={worst(h)} />
                  ) : (
                    <span className="w-6" />
                  )}
                </button>
              </li>
            );
          })}
        </ul>
      </div>
      <div className={cn(!open && 'hidden lg:block')}>
        {open ? (
          <Replay key={open.id} record={open} onBack={() => setOpenId(null)} />
        ) : (
          <p className="pt-24 text-center text-lg text-ink-soft">Pick a hand to step through it.</p>
        )}
      </div>
    </main>
  );
}

/** The hero's cards come off the end of the deck. */
const heroCards = (h: HandRecord): number[] => h.deck.slice(-2).sort((a, b) => b - a);

function Replay({ record, onBack }: { record: HandRecord; onBack: () => void }) {
  const states = useMemo(() => replay(record), [record]);
  const [step, setStep] = useState(record.decisions[0]?.step ?? 0);
  const [showAll, setShowAll] = useState(false);
  const hand = states[step]!;
  const end = states.length - 1;
  const decision = record.decisions.find((d) => d.step === step);
  const event = step > 0 ? hand.log[step - 1] : undefined;
  return (
    <div className="space-y-5">
      <button
        type="button"
        onClick={onBack}
        className="flex min-h-11 items-center gap-2 font-semibold lg:hidden"
      >
        <ArrowIcon back /> All hands
      </button>
      <div className="overflow-hidden rounded-2xl bg-cloth text-white">
        <div className="h-[27rem] p-3 sm:h-[30rem] sm:p-5">
          <Table hand={hand} showAll={showAll} />
        </div>
        <div className="space-y-2 bg-cloth-deep p-3">
          <p className="min-h-6 text-center" aria-live="polite">
            {event ? sentence(hand, event) : 'Cards are dealt'}
            {step === end && `. Result: ${signed(record.net)}`}
          </p>
          <div className="flex gap-2">
            <Button
              look="onCloth"
              className="flex-1"
              disabled={step === 0}
              onClick={() => setStep(step - 1)}
            >
              Back
            </Button>
            <Button
              look="onCloth"
              className="flex-1"
              aria-pressed={showAll}
              onClick={() => setShowAll(!showAll)}
            >
              {showAll ? 'Hide cards' : 'Show cards'}
            </Button>
            <Button
              look="chip"
              className="flex-1"
              disabled={step === end}
              onClick={() => setStep(step + 1)}
            >
              Forward
            </Button>
          </div>
        </div>
      </div>
      {record.decisions.length > 0 && (
        <nav aria-label="Your decisions" className="flex flex-wrap gap-1.5">
          {record.decisions.map((d) => (
            <button
              key={d.step}
              type="button"
              aria-pressed={d.step === step}
              onClick={() => setStep(d.step)}
              className={cn(
                'flex min-h-11 items-center gap-2 rounded-lg px-2 pr-3 font-semibold capitalize',
                d.step === step
                  ? 'bg-paper ring-1 ring-ink'
                  : 'bg-paper ring-1 ring-rule hover:ring-ink-faint',
              )}
            >
              <VerdictBadge small verdict={d.verdict} /> {d.street}
            </button>
          ))}
        </nav>
      )}
      {decision && (
        <div className="max-w-2xl rounded-2xl bg-paper p-5 ring-1 ring-rule">
          <Review analysis={decision.analysis} grade={decision.grade} />
        </div>
      )}
    </div>
  );
}
