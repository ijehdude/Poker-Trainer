'use client';

import { type ReactNode, useCallback, useEffect, useState } from 'react';
import { explain, percent, POSITION_NAMES } from '@/coach/explain';
import { LiveRead, Review } from '@/components/coach/Review';
import { VerdictBadge } from '@/components/coach/Verdict';
import { useReady } from '@/components/site/Providers';
import { ActionBar, typingOrBusy } from '@/components/table/ActionBar';
import { Stage } from '@/components/table/Stage';
import { Table } from '@/components/table/Table';
import { Button, Key } from '@/components/ui/Button';
import { Dialog } from '@/components/ui/Dialog';
import type { Analysis } from '@/engine/analyze';
import type { Action } from '@/engine/hand';
import type { StyleId } from '@/engine/policy';
import type { Decision } from '@/lib/history';
import { play, type Sound } from '@/lib/sound';
import { cn } from '@/lib/cn';
import { useGame } from '@/store/game';
import { useSettings } from '@/store/settings';
import { useTable } from '@/store/table';
import { NewTable } from './NewTable';

const SOUND_OF: Record<Action['type'], Sound> = {
  fold: 'fold',
  check: 'check',
  call: 'chips',
  bet: 'chips',
  raise: 'chips',
};

export function PlayScreen() {
  const ready = useReady();
  const { hand, analysis, decisions, revealed, deal, heroAct, opponentAct, finish, reveal } =
    useGame();
  const table = useTable();
  const { soundEnabled, liveNumbers, startingStackBB } = useSettings();
  const [choosing, setChoosing] = useState(false);

  const hero = hand?.seats[0];
  const heroTurn = Boolean(hand && !hand.done && hand.toAct === 0);
  const heroFolded = hero?.status === 'folded';
  const between = !hand || hand.done || heroFolded;

  // Opponents act one at a time, at a readable pace.
  useEffect(() => {
    if (!hand || hand.done || hand.toAct === 0) return;
    const pace = heroFolded ? 260 : 600 + Math.random() * 350;
    const timer = setTimeout(opponentAct, pace);
    return () => clearTimeout(timer);
  }, [hand, heroFolded, opponentAct]);

  const events = hand?.log.length ?? 0;
  useEffect(() => {
    if (!soundEnabled || !hand) return;
    const last = hand.log[events - 1];
    play(
      hand.done && hand.payouts.some((p) => p.seat === 0)
        ? 'win'
        : last
          ? SOUND_OF[last.type]
          : 'deal',
    );
    // One sound per event, not per render.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [events, hand?.number, hand?.done]);

  const next = useCallback(() => {
    finish();
    if (useTable.getState().status === 'playing') deal();
  }, [deal, finish]);

  useEffect(() => {
    if (!between || !ready || table.status !== 'playing') return;
    const onKey = (e: KeyboardEvent) => {
      if (typingOrBusy(e) || e.repeat || (e.key !== ' ' && e.key !== 'Enter')) return;
      if (e.target instanceof HTMLElement && /^(BUTTON|A)$/.test(e.target.tagName)) return;
      e.preventDefault();
      next();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [between, next, ready, table.status]);

  const start = (styles: StyleId[], stackBB: number) => {
    table.open(styles, stackBB * 2);
    setChoosing(false);
    deal();
  };

  if (!ready) return <main id="main" className="flex-1 bg-cloth" aria-busy />;

  if (table.status === 'none') {
    return (
      <main
        id="main"
        className="grid min-h-0 flex-1 place-items-center overflow-y-auto bg-cloth p-3"
      >
        <div className="w-full max-w-lg rounded-2xl bg-paper p-5 shadow-lift">
          <h1 className="text-3xl">Pick your opponents</h1>
          <p className="mb-2 mt-1 text-ink-soft">Each one has habits you can learn to beat.</p>
          <NewTable onStart={start} />
        </div>
      </main>
    );
  }

  const last = decisions[decisions.length - 1];
  const waiting = hand && !hand.done && hand.toAct > 0 ? hand.seats[hand.toAct]!.name : null;

  return (
    <>
      <Stage
        top={
          <div className="flex h-9 shrink-0 items-center justify-between px-3 text-[0.9375rem] text-cloth-mist sm:px-6">
            <span>Hand {hand && !hand.done ? hand.number : Math.max(1, table.handsPlayed)}</span>
            <button
              type="button"
              onClick={() => setChoosing(true)}
              className="-mr-2 h-9 rounded-lg px-2 font-semibold hover:text-white"
            >
              New table
            </button>
          </div>
        }
        table={
          hand ? (
            <Table hand={hand} />
          ) : (
            <Resume hands={table.handsPlayed} chips={table.players[0]?.stack ?? 0} />
          )
        }
        summary={summaryLine({ heroTurn, liveNumbers, analysis, last })}
        dock={
          <div className="flex min-h-[6.5rem] flex-col justify-end">
            {heroTurn && hand ? (
              <ActionBar key={`${hand.number}-${hand.log.length}`} hand={hand} onAct={heroAct} />
            ) : table.status === 'busted' ? (
              <Ending title="You are out of chips">
                <Button
                  look="chip"
                  size="lg"
                  className="flex-1"
                  onClick={() => {
                    table.rebuy(startingStackBB * 2);
                    deal();
                  }}
                >
                  Buy back in
                </Button>
                <Button
                  look="onCloth"
                  size="lg"
                  className="flex-1"
                  onClick={() => setChoosing(true)}
                >
                  New table
                </Button>
              </Ending>
            ) : table.status === 'won' ? (
              <Ending title="You won every chip on the table">
                <Button look="chip" size="lg" className="flex-1" onClick={() => setChoosing(true)}>
                  New table
                </Button>
              </Ending>
            ) : between ? (
              <Button look="chip" size="lg" className="mx-auto w-full max-w-xl" onClick={next}>
                {hand ? 'Next hand' : 'Deal'} <Key>Space</Key>
              </Button>
            ) : (
              <p className="pb-4 text-center text-cloth-mist">{waiting} is thinking</p>
            )}
          </div>
        }
        sheet={
          <Notes
            heroTurn={heroTurn}
            liveNumbers={liveNumbers}
            analysis={analysis}
            decisions={decisions}
            revealed={revealed}
            onReveal={reveal}
          />
        }
      />
      <Dialog open={choosing} onClose={() => setChoosing(false)} title="New table">
        <NewTable onStart={start} />
      </Dialog>
    </>
  );
}

function Resume({ hands, chips }: { hands: number; chips: number }) {
  if (chips === 0) return null;
  return (
    <div className="grid h-full place-items-center text-center">
      <div>
        <h1 className="text-4xl">Your seat is waiting</h1>
        <p className="mt-2 text-lg text-cloth-mist">
          {hands} {hands === 1 ? 'hand' : 'hands'} played, {chips} chips in front of you.
        </p>
      </div>
    </div>
  );
}

function Ending({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="mx-auto w-full max-w-xl animate-rise space-y-2.5 text-center">
      <p className="font-sign text-2xl font-extrabold">{title}</p>
      <div className="flex gap-2">{children}</div>
    </div>
  );
}

function summaryLine({
  heroTurn,
  liveNumbers,
  analysis: a,
  last,
}: {
  heroTurn: boolean;
  liveNumbers: boolean;
  analysis: Analysis | null;
  last?: Decision;
}): ReactNode {
  if (heroTurn && liveNumbers && a) {
    if (a.kind === 'open')
      return (
        <span>
          Folded to you in {POSITION_NAMES[a.position].replace('under the gun', 'first position')}
        </span>
      );
    return (
      <span>
        You win <b className="num text-lg">{percent(a.equity)}</b>
        {a.toCall > 0 && (
          <>
            , need <b className="num text-lg">{percent(a.need)}</b> to call
          </>
        )}
      </span>
    );
  }
  if (last && !heroTurn) {
    return (
      <>
        <VerdictBadge small verdict={last.verdict} />
        <span className="line-clamp-2 text-base">
          {explain(last.analysis, last.grade).headline}
        </span>
      </>
    );
  }
  return (
    <span className="text-ink-soft">
      {heroTurn ? 'Your turn' : 'The coach speaks up after you act'}
    </span>
  );
}

/** The coach's page: live numbers on your turn, feedback after it. */
function Notes({
  heroTurn,
  liveNumbers,
  analysis,
  decisions,
  revealed,
  onReveal,
}: {
  heroTurn: boolean;
  liveNumbers: boolean;
  analysis: Analysis | null;
  decisions: Decision[];
  revealed: boolean;
  onReveal: () => void;
}) {
  const [picked, setPicked] = useState<number | null>(null);
  useEffect(() => setPicked(null), [decisions.length]);
  const shown = decisions[picked ?? decisions.length - 1];

  if (heroTurn && picked === null) {
    return (
      <div className="space-y-5">
        <h2 className="text-[1.625rem]">Your turn</h2>
        {!analysis ? (
          <p className="text-ink-soft">Reading the table…</p>
        ) : liveNumbers || revealed ? (
          <LiveRead analysis={analysis} revealed={revealed} onReveal={onReveal} />
        ) : (
          <Button look="plain" className="w-full" onClick={onReveal}>
            Show me the answer
          </Button>
        )}
        {decisions.length > 0 && <Steps decisions={decisions} current={-1} onPick={setPicked} />}
      </div>
    );
  }
  if (!shown) {
    return (
      <div className="space-y-2">
        <h2 className="text-[1.625rem]">Coach</h2>
        <p className="text-ink-soft">
          Play your hand. After each decision you will see how good it was, what the other options
          were worth, and which hands your opponent was likely to have.
        </p>
      </div>
    );
  }
  return (
    <div className="space-y-5">
      {(decisions.length > 1 || heroTurn) && (
        <Steps
          decisions={decisions}
          current={decisions.indexOf(shown)}
          onPick={setPicked}
          back={heroTurn ? () => setPicked(null) : undefined}
        />
      )}
      <Review analysis={shown.analysis} grade={shown.grade} />
    </div>
  );
}

function Steps({
  decisions,
  current,
  onPick,
  back,
}: {
  decisions: Decision[];
  current: number;
  onPick: (i: number) => void;
  back?: () => void;
}) {
  return (
    <nav aria-label="Decisions this hand" className="flex flex-wrap gap-1.5">
      {decisions.map((d, i) => (
        <button
          key={d.step}
          type="button"
          aria-pressed={i === current}
          onClick={() => onPick(i)}
          className={cn(
            'flex min-h-10 items-center gap-2 rounded-lg px-2 pr-3 text-[0.9375rem] font-semibold capitalize',
            i === current ? 'bg-rule' : 'bg-sheet hover:bg-rule',
          )}
        >
          <VerdictBadge small verdict={d.verdict} />
          {d.street}
        </button>
      ))}
      {back && (
        <button
          type="button"
          onClick={back}
          className="min-h-10 rounded-lg px-3 text-[0.9375rem] font-semibold text-move-raise hover:bg-sheet"
        >
          Back to this decision
        </button>
      )}
    </nav>
  );
}
