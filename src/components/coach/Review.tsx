'use client';

import { explain, percent, POSITION_NAMES } from '@/coach/explain';
import { type Analysis, type Grade, type VillainRead } from '@/engine/analyze';
import { CLASS_NAMES, classOf } from '@/engine/combos';
import { STYLES } from '@/engine/policy';
import { openChart } from '@/engine/preflop';
import { Button } from '@/components/ui/Button';
import { Ask } from './Ask';
import { EquityMeter, MixBars, OptionBars } from './Numbers';
import { RangeGrid } from './RangeGrid';
import { VerdictBadge } from './Verdict';

/** What an opponent can have: the piece most players never get to see. */
function RangeRead({ villain: v }: { villain: VillainRead }) {
  if (!v.grid) return null;
  return (
    <section className="space-y-3 border-t border-rule pt-4">
      <div>
        <h3 className="text-xl">What {v.name} can have</h3>
        <p className="text-ink-soft">
          About {percent(Math.max(v.width, 0.01))} of all hands. {STYLES[v.style].name}:{' '}
          {STYLES[v.style].blurb}
        </p>
      </div>
      {v.mix && <MixBars mix={v.mix} />}
      <RangeGrid levels={v.grid} label={`Starting hands ${v.name} can have`} />
    </section>
  );
}

/** The chart an opening decision was graded on, with this hand marked. */
function OpeningChart({ analysis: a }: { analysis: Analysis }) {
  const { hands } = openChart(a.position, a.chart!.headsUp ? 2 : 6);
  return (
    <section className="space-y-3 border-t border-rule pt-4">
      <h3 className="text-xl">
        Hands to raise {a.position === 'UTG' ? '' : 'from '}
        {POSITION_NAMES[a.position]}
      </h3>
      <RangeGrid
        moves={CLASS_NAMES.map((_, i) => (hands.has(i) ? 'raise' : 'fold'))}
        highlight={classOf(a.hero[0], a.hero[1])}
        label={`Opening chart for ${POSITION_NAMES[a.position]}`}
      />
    </section>
  );
}

/** Full feedback on one decision. */
export function Review({
  analysis,
  grade,
  ask = true,
}: {
  analysis: Analysis;
  grade: Grade;
  ask?: boolean;
}) {
  const { headline, points } = explain(analysis, grade);
  const villain = analysis.villains[analysis.focus];
  return (
    <div className="space-y-4">
      <div className="space-y-2" aria-live="polite">
        <VerdictBadge verdict={grade.verdict} />
        <h2 className="text-[1.625rem]">{headline}</h2>
      </div>
      <ul className="space-y-2">
        {points.map((p) => (
          <li key={p}>{p}</li>
        ))}
      </ul>
      <OptionBars analysis={analysis} chosen={grade.chosen} />
      {ask && <Ask analysis={analysis} grade={grade} />}
      {analysis.chart ? (
        <OpeningChart analysis={analysis} />
      ) : (
        villain && <RangeRead villain={villain} />
      )}
    </div>
  );
}

/** The numbers in front of the hero before acting. */
export function LiveRead({
  analysis,
  revealed,
  onReveal,
}: {
  analysis: Analysis;
  revealed: boolean;
  onReveal: () => void;
}) {
  const villain = analysis.villains[analysis.focus];
  const opening = analysis.kind === 'open';
  return (
    <div className="space-y-4">
      {opening ? (
        <p>Everyone has folded to you. Is this hand good enough to raise from here?</p>
      ) : (
        <EquityMeter analysis={analysis} />
      )}
      {revealed ? (
        <OptionBars analysis={analysis} />
      ) : (
        <Button look="plain" className="w-full" onClick={onReveal}>
          Show me the answer
        </Button>
      )}
      {villain && !opening && <RangeRead villain={villain} />}
    </div>
  );
}
