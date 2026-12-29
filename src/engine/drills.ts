/**
 * Endless drills. Instead of a fixed question list, hands are played out by
 * the same opponents as in Play mode until the hero reaches the kind of
 * decision being practised. Spots without a clear answer are thrown away.
 */

import { type Analysis, analyze, publicView } from './analyze';
import { shuffledDeck } from './cards';
import { classOf, comboIndex } from './combos';
import { act, type Action, dealHand, type Hand } from './hand';
import {
  chooseAction,
  policyFor,
  startingRanges,
  STYLE_IDS,
  type StyleId,
  updateRanges,
} from './policy';
import { HAND_RANK } from './preflop';
import { seededRng } from './rng';

export type DrillCategory =
  | 'preflop-open'
  | 'preflop-defend'
  | 'cbet'
  | 'turn-barrel'
  | 'river-bluffcatch'
  | 'pot-odds';

export const DRILLS: { id: DrillCategory; name: string; blurb: string }[] = [
  {
    id: 'preflop-open',
    name: 'Opening hands',
    blurb: 'Everyone has folded to you. Raise or fold?',
  },
  {
    id: 'preflop-defend',
    name: 'Facing a raise',
    blurb: 'Someone raised first. Fold, call, or raise again?',
  },
  { id: 'cbet', name: 'Flop bets', blurb: 'You raised before the flop. Bet again, and how much?' },
  {
    id: 'turn-barrel',
    name: 'Turn bets',
    blurb: 'Your flop bet got called. Keep firing or slow down?',
  },
  {
    id: 'river-bluffcatch',
    name: 'River calls',
    blurb: 'They bet the river. Pay them off or let it go?',
  },
  { id: 'pot-odds', name: 'Pot odds', blurb: 'Work out the price of a call, fast.' },
];

export interface SpotDrill {
  kind: 'spot';
  category: DrillCategory;
  hand: Hand;
  analysis: Analysis;
}

export interface OddsDrill {
  kind: 'odds';
  category: 'pot-odds';
  /** Pot before the bet. */
  pot: number;
  bet: number;
  /** Percentages to choose from, ascending. */
  choices: number[];
  answer: number;
}

export type Drill = SpotDrill | OddsDrill;

const WANTED: Record<Exclude<DrillCategory, 'pot-odds'>, (a: Analysis) => boolean> = {
  'preflop-open': (a) => a.kind === 'open',
  'preflop-defend': (a) => a.kind === 'vs-open' || a.kind === 'vs-3bet',
  cbet: (a) => a.kind === 'cbet',
  'turn-barrel': (a) => a.kind === 'barrel' && a.street === 'turn',
  'river-bluffcatch': (a) => a.street === 'river' && a.kind === 'vs-bet',
};

const NAMES = ['Vault', 'Sterling', 'Maverick', 'Penny', 'Nova', 'Mason', 'Riot', 'Dax'];

export function makeDrill(category: DrillCategory, seed: number): Drill {
  const rng = seededRng(seed);
  if (category === 'pot-odds') return oddsDrill(rng);
  const until = Date.now() + 6000;
  for (;;) {
    const drill = tryHand(category, rng, Date.now() > until);
    if (drill) return drill;
  }
}

function tryHand(
  category: Exclude<DrillCategory, 'pot-odds'>,
  rng: () => number,
  relaxed: boolean,
): SpotDrill | null {
  const styles = Array.from({ length: 4 }, () => STYLE_IDS[Math.floor(rng() * STYLE_IDS.length)]!);
  const offset = Math.floor(rng() * NAMES.length);
  const players = [null, ...styles].map((style: StyleId | null, i) => ({
    name: style ? NAMES[(offset + i) % NAMES.length]! : 'You',
    isHero: i === 0,
    style,
    stack: 200,
  }));
  let hand = dealHand({
    players,
    button: Math.floor(rng() * 5),
    sb: 1,
    bb: 2,
    number: 1,
    deck: shuffledDeck(rng),
  });
  let ranges = startingRanges(hand);
  // The hero plays a normal game until the spot comes up.
  let heroRange = new Float32Array(1326).fill(1);

  while (!hand.done && hand.seats[0]!.status === 'in') {
    const id = hand.toAct;
    const seat = hand.seats[id]!;
    const policy = policyFor(hand, id, ranges[id] ?? heroRange);
    const combo = comboIndex(seat.cards![0], seat.cards![1]);
    if (id === 0 && couldMatch(category, hand)) {
      const view = publicView(hand, 0);
      const analysis = analyze({ hand: view, hero: 0, ranges });
      if (WANTED[category](analysis)) {
        return relaxed || worthAsking(category, analysis, rng)
          ? { kind: 'spot', category, hand: view, analysis }
          : null;
      }
    }
    const action: Action = chooseAction(hand, id, combo, policy, rng);
    if (id === 0 && action.type === 'fold') return null;
    const next = act(hand, action);
    ranges = updateRanges(hand, next, ranges, action, policy);
    if (id === 0)
      heroRange = heroRange.map(
        (w, i) =>
          w *
          (action.type === 'bet' || action.type === 'raise'
            ? policy.aggressive[i]!
            : policy.passive[i]!),
      );
    hand = next;
  }
  return null;
}

/** Cheap test on the public state, so most hands skip the full analysis. */
function couldMatch(category: DrillCategory, hand: Hand): boolean {
  if (category === 'preflop-open' || category === 'preflop-defend')
    return hand.street === 'preflop';
  if (category === 'cbet') return hand.street === 'flop' && hand.bet === 0;
  if (category === 'turn-barrel') return hand.street === 'turn' && hand.bet === 0;
  return hand.street === 'river' && hand.bet > 0;
}

function worthAsking(category: DrillCategory, a: Analysis, rng: () => number): boolean {
  const best = a.options[a.best]!;
  const rival = Math.max(...a.options.filter((o) => o.type !== best.type).map((o) => o.ev));
  if (best.ev - rival < Math.max(0.08, (0.05 * a.pot) / a.bb)) return false;
  if (category === 'preflop-open') {
    // Mostly hands near the edge of the chart; the occasional obvious one.
    const distance = Math.abs(HAND_RANK[classOf(a.hero[0], a.hero[1])]! - a.chart!.width);
    return distance < 0.14 || rng() < 0.15;
  }
  if (category === 'preflop-defend') return best.type !== 'fold' || a.equity > 0.33 || rng() < 0.25;
  if (category === 'river-bluffcatch') return (a.equity > 0.08 && a.equity < 0.9) || rng() < 0.2;
  return true;
}

function oddsDrill(rng: () => number): OddsDrill {
  const pick = <T>(xs: readonly T[]) => xs[Math.floor(rng() * xs.length)]!;
  const pot = pick([10, 12, 15, 20, 24, 30, 36, 40, 50, 60, 80, 100]);
  const bet = Math.max(2, Math.round(pot * pick([0.25, 0.33, 0.5, 0.6, 0.75, 1, 1.25, 1.5, 2])));
  const answer = Math.round((100 * bet) / (pot + 2 * bet));
  // Wrong answers are the mistakes people make, not random numbers.
  const traps = [
    Math.round((100 * bet) / (pot + bet)),
    Math.round((50 * bet) / pot),
    answer + 7,
    answer - 7,
    answer + 13,
  ];
  const choices = new Set([answer]);
  for (const t of traps)
    if (choices.size < 4 && t > 3 && t < 90 && [...choices].every((c) => Math.abs(c - t) >= 4))
      choices.add(t);
  return {
    kind: 'odds',
    category: 'pot-odds',
    pot,
    bet,
    choices: [...choices].sort((a, b) => a - b),
    answer,
  };
}
