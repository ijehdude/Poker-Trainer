'use client';

import { useSearchParams } from 'next/navigation';
import { useCallback, useEffect, useRef, useState } from 'react';
import { explain, optionLabel, percent } from '@/coach/explain';
import { Review } from '@/components/coach/Review';
import { VerdictBadge } from '@/components/coach/Verdict';
import { useReady } from '@/components/site/Providers';
import { typingOrBusy } from '@/components/table/ActionBar';
import { Chips } from '@/components/table/Chips';
import { Stage } from '@/components/table/Stage';
import { Table } from '@/components/table/Table';
import { Button, Key } from '@/components/ui/Button';
import { type Grade, grade } from '@/engine/analyze';
import { type Drill, type DrillCategory, DRILLS, type OddsDrill } from '@/engine/drills';
import { cn } from '@/lib/cn';
import { engine } from '@/lib/engine';
import { isRight } from '@/lib/stats';
import { lastEvent, storyOf } from '@/lib/story';
import { useDrills } from '@/store/drills';

type Answer = { kind: 'spot'; grade: Grade } | { kind: 'odds'; choice: number };

const isCategory = (x: string | null): x is DrillCategory => DRILLS.some((d) => d.id === x);

export function DrillScreen() {
  const ready = useReady();
  const asked = useSearchParams().get('c');
  const [category, setCategory] = useState<DrillCategory>(
    isCategory(asked) ? asked : 'preflop-open',
  );
  const [drill, setDrill] = useState<Drill | null>(null);
  const [answer, setAnswer] = useState<Answer | null>(null);
  const [streak, setStreak] = useState(0);
  const { progress, record } = useDrills();
  /** The following question is prepared while this one is being read. */
  const upcoming = useRef<{ category: DrillCategory; drill: Promise<Drill> } | null>(null);
  const request = useRef(0);

  const load = useCallback(async (wanted: DrillCategory) => {
    const id = ++request.current;
    setAnswer(null);
    const queued = upcoming.current?.category === wanted ? upcoming.current.drill : null;
    if (!queued) setDrill(null);
    const next = await (queued ?? engine.drill(wanted));
    if (request.current !== id) return;
    setDrill(next);
    upcoming.current = { category: wanted, drill: engine.drill(wanted) };
  }, []);

  useEffect(() => {
    void load(category);
    document
      .querySelector('[data-drill][aria-pressed=true]')
      ?.scrollIntoView({ inline: 'center', block: 'nearest' });
  }, [category, load]);

  const settle = useCallback(
    (right: boolean, result: Answer) => {
      setAnswer(result);
      setStreak((n) => (right ? n + 1 : 0));
      record(category, right);
    },
    [category, record],
  );
  const choose = useCallback(
    (i: number) => {
      if (!drill || answer) return;
      if (drill.kind === 'odds') {
        const choice = drill.choices[i];
        if (choice !== undefined) settle(choice === drill.answer, { kind: 'odds', choice });
        return;
      }
      const option = drill.analysis.options[i];
      if (!option) return;
      const result = grade(drill.analysis, { type: option.type, to: option.to });
      settle(isRight(result.verdict), { kind: 'spot', grade: result });
    },
    [answer, drill, settle],
  );

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (typingOrBusy(e) || e.repeat) return;
      if (answer && (e.key === ' ' || e.key === 'Enter')) {
        if (e.target instanceof HTMLElement && /^(BUTTON|A)$/.test(e.target.tagName)) return;
        e.preventDefault();
        void load(category);
      } else if (/^[1-9]$/.test(e.key)) choose(Number(e.key) - 1);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [answer, category, choose, load]);

  const p = ready ? progress[category] : undefined;
  const info = DRILLS.find((d) => d.id === category)!;

  return (
    <Stage
      sheetTitle={answer ? 'Coach' : 'The hand so far'}
      top={
        <div className="shrink-0 border-b border-white/10 bg-cloth-deep">
          <div
            className="flex gap-1 overflow-x-auto px-2 py-1.5 [scrollbar-width:none] sm:px-5"
            role="group"
            aria-label="Drill type"
          >
            {DRILLS.map((d) => (
              <button
                key={d.id}
                type="button"
                data-drill
                aria-pressed={d.id === category}
                onClick={() => setCategory(d.id)}
                className={cn(
                  'min-h-10 shrink-0 whitespace-nowrap rounded-lg px-3 font-sign text-base font-bold',
                  d.id === category ? 'bg-white text-ink' : 'text-cloth-mist hover:text-white',
                )}
              >
                {d.name}
              </button>
            ))}
          </div>
        </div>
      }
      table={
        !drill ? (
          <div className="grid h-full place-items-center text-lg text-cloth-mist">
            Dealing a hand…
          </div>
        ) : drill.kind === 'odds' ? (
          <OddsQuestion drill={drill} answer={answer?.kind === 'odds' ? answer.choice : null} />
        ) : (
          <Table hand={drill.hand} />
        )
      }
      summary={drill?.kind === 'spot' ? <Line drill={drill} answer={answer} /> : undefined}
      dock={
        <div className="mx-auto flex min-h-[6.5rem] w-full max-w-xl flex-col justify-end gap-2">
          <p className="flex justify-between text-[0.9375rem] text-cloth-mist">
            <span>{p ? `${p.correct} of ${p.attempts} right` : info.blurb}</span>
            {streak > 1 && <span>{streak} in a row</span>}
          </p>
          {answer ? (
            <Button look="chip" size="lg" className="w-full" onClick={() => void load(category)}>
              Next <Key>Space</Key>
            </Button>
          ) : (
            <div className="flex flex-wrap gap-2">
              {drill?.kind === 'spot' &&
                drill.analysis.options.map((o, i) => (
                  <Button
                    key={`${o.type}${o.to}`}
                    look="plain"
                    size="lg"
                    className="min-w-fit flex-1 basis-[29%] whitespace-nowrap !px-2 !ring-0"
                    onClick={() => choose(i)}
                  >
                    {optionLabel(o, drill.analysis)} <Key>{String(i + 1)}</Key>
                  </Button>
                ))}
              {drill?.kind === 'odds' &&
                drill.choices.map((c, i) => (
                  <Button
                    key={c}
                    look="plain"
                    size="lg"
                    className="flex-1 !px-2 !ring-0"
                    onClick={() => choose(i)}
                  >
                    {c}% <Key>{String(i + 1)}</Key>
                  </Button>
                ))}
            </div>
          )}
        </div>
      }
      sheet={
        !drill ? null : drill.kind === 'odds' ? (
          <OddsNotes drill={drill} answer={answer?.kind === 'odds' ? answer.choice : null} />
        ) : answer?.kind === 'spot' ? (
          <Review analysis={drill.analysis} grade={answer.grade} />
        ) : (
          <div className="space-y-4">
            <div>
              <h2 className="text-[1.625rem]">{info.name}</h2>
              <p className="text-ink-soft">{info.blurb}</p>
            </div>
            {storyOf(drill.hand).map((s) => (
              <section key={s.street}>
                <h3 className="text-xl">{s.title}</h3>
                <p>{s.lines.length > 0 ? `${s.lines.join('. ')}.` : 'You act first.'}</p>
              </section>
            ))}
          </div>
        )
      }
    />
  );
}

function Line({
  drill,
  answer,
}: {
  drill: Extract<Drill, { kind: 'spot' }>;
  answer: Answer | null;
}) {
  if (answer?.kind === 'spot') {
    return (
      <>
        <VerdictBadge small verdict={answer.grade.verdict} />
        <span className="line-clamp-2 text-base">
          {explain(drill.analysis, answer.grade).headline}
        </span>
      </>
    );
  }
  return <span>{lastEvent(drill.hand)}. Your move.</span>;
}

function OddsQuestion({ drill, answer }: { drill: OddsDrill; answer: number | null }) {
  return (
    <div className="grid h-full place-items-center text-center">
      <div className="space-y-5">
        <div className="flex items-end justify-center gap-10">
          {[
            ['Pot', drill.pot],
            ['They bet', drill.bet],
          ].map(([label, n]) => (
            <div key={label} className="space-y-1">
              <p className="text-cloth-mist">{label}</p>
              <p className="num text-6xl leading-none">{n}</p>
            </div>
          ))}
        </div>
        <h1 className="mx-auto max-w-sm text-3xl">How often do you need to win to call?</h1>
        <div className="min-h-[3.5rem]">
          {answer !== null && (
            <p className="mx-auto max-w-sm animate-rise text-lg lg:hidden">
              {answer === drill.answer ? 'Right.' : `Not quite: ${drill.answer}%.`} You pay{' '}
              {drill.bet} to win a final pot of {drill.pot + 2 * drill.bet}.
            </p>
          )}
        </div>
      </div>
    </div>
  );
}

function OddsNotes({ drill, answer }: { drill: OddsDrill; answer: number | null }) {
  const total = drill.pot + 2 * drill.bet;
  if (answer === null) {
    return (
      <div className="space-y-2">
        <h2 className="text-[1.625rem]">Pot odds</h2>
        <p className="text-ink-soft">
          Divide what you pay by the whole pot after you call. If you win more often than that,
          calling makes money.
        </p>
      </div>
    );
  }
  return (
    <div className="space-y-4">
      <VerdictBadge verdict={answer === drill.answer ? 'best' : 'mistake'} />
      <h2 className="text-[1.625rem]">
        {answer === drill.answer
          ? `${drill.answer}% is right.`
          : `It is ${drill.answer}%, not ${answer}%.`}
      </h2>
      <p>
        You pay {drill.bet}. After you call, the pot is {drill.pot} + {drill.bet} + {drill.bet} ={' '}
        {total}.
      </p>
      <p className="num text-2xl">
        {drill.bet} ÷ {total} = {percent(drill.bet / total)}
      </p>
      <div className="flex gap-4 rounded-xl bg-cloth p-4">
        <Chips amount={drill.bet} label="to call" />
        <Chips amount={drill.pot + drill.bet} label="to win" />
      </div>
      {answer !== drill.answer &&
        answer === Math.round((100 * drill.bet) / (drill.pot + drill.bet)) && (
          <p>
            You left your own call out of the final pot. It counts too, because you win it back.
          </p>
        )}
    </div>
  );
}
