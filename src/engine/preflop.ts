/**
 * Preflop knowledge: the equity table, a ranking of all 169 starting hands,
 * and the opening charts the coach grades against.
 */

import { RANK_CHARS } from './cards';
import { CLASS_COMBOS, CLASS_COUNT, CLASS_NAMES, COMBO_COUNT, parseRange } from './combos';
import { PREFLOP_EQUITY } from './data/preflopEquity';
import type { Position } from './hand';

const N = CLASS_COUNT;

/** Heads-up all-in equity of class i against class j, at [i * 169 + j]. */
export const CLASS_EQUITY = new Float32Array(N * N);
{
  const ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';
  const value = new Map([...ALPHABET].map((ch, i) => [ch, i]));
  let at = 0;
  for (let i = 0; i < N; i++) {
    for (let j = i; j < N; j++) {
      const v = (value.get(PREFLOP_EQUITY[at++]!)! << 6) | value.get(PREFLOP_EQUITY[at++]!)!;
      CLASS_EQUITY[i * N + j] = v / 4095;
      CLASS_EQUITY[j * N + i] = 1 - v / 4095;
    }
  }
}

/**
 * How much better a hand plays than its raw all-in equity suggests: suited and
 * connected hands make disguised big hands, small pairs make sets, and ragged
 * offsuit hands mostly make second-best pairs. In equity points.
 */
export const PLAYABILITY = Float32Array.from(CLASS_NAMES, (name) => {
  const hi = RANK_CHARS.indexOf(name[0]!);
  const lo = RANK_CHARS.indexOf(name[1]!);
  if (hi === lo) return 0.025;
  const gap = hi - lo - 1;
  const connected = gap === 0 ? 0.02 : gap === 1 ? 0.013 : gap === 2 ? 0.006 : 0;
  const wheelAce = hi === 12 && lo <= 3 ? 0.008 : 0;
  return name.endsWith('s') ? 0.03 + connected + wheelAce : connected * 0.6 - 0.02;
});

/**
 * Where each class ranks among all starting hands: 0 is the best, 1 the worst,
 * measured in share of holdings. Blends equity against any two cards with
 * equity against the hands that actually put money in.
 */
export const HAND_RANK = new Float32Array(N);
{
  const against = (i: number, field: ArrayLike<number>) => {
    let won = 0;
    let weight = 0;
    for (let j = 0; j < N; j++) {
      const w = field[j]! * CLASS_COMBOS[j]!;
      won += w * CLASS_EQUITY[i * N + j]!;
      weight += w;
    }
    return won / weight;
  };
  const rankBy = (metric: number[]) => {
    const order = metric.map((_, i) => i).sort((a, b) => metric[b]! - metric[a]!);
    let seen = 0;
    for (const i of order) {
      HAND_RANK[i] = (seen + CLASS_COMBOS[i]! / 2) / COMBO_COUNT;
      seen += CLASS_COMBOS[i]!;
    }
  };
  const all = new Float32Array(N).fill(1);
  const vsAny = CLASS_NAMES.map((_, i) => against(i, all));
  rankBy(vsAny);
  const strong = HAND_RANK.map((r) => (r < 0.25 ? 1 : 0));
  rankBy(vsAny.map((e, i) => 0.4 * e + 0.6 * against(i, strong) + PLAYABILITY[i]!));
}

/** Raise-first-in charts for 100bb cash games, in standard notation. */
export const OPEN_CHARTS: Record<Exclude<Position, 'BB'>, string> = {
  UTG: '66+ A3s+ K9s+ Q9s+ J9s+ T9s ATo+ KJo+',
  HJ: '55+ A2s+ K8s+ Q9s+ J9s+ T8s+ 98s 87s 76s ATo+ KTo+ QJo',
  CO: '22+ A2s+ K4s+ Q7s+ J8s+ T8s+ 97s+ 87s 76s 65s A8o+ A5o KTo+ QTo+ JTo',
  BTN: '22+ A2s+ K2s+ Q3s+ J5s+ T6s+ 96s+ 85s+ 75s+ 64s+ 53s+ A3o+ K8o+ Q9o+ J9o+ T8o+ 98o',
  SB: '22+ A2s+ K2s+ Q4s+ J6s+ T6s+ 96s+ 85s+ 75s+ 64s+ 54s A2o+ K8o+ Q9o+ J9o+ T9o',
};

const HEADS_UP_WIDTH = 0.8;

export interface OpenChart {
  hands: ReadonlySet<number>;
  /** Share of all holdings in the chart. */
  width: number;
}

const share = (hands: ReadonlySet<number>) =>
  [...hands].reduce((sum, i) => sum + CLASS_COMBOS[i]!, 0) / COMBO_COUNT;

const CHARTS = new Map<Position, OpenChart>(
  (Object.entries(OPEN_CHARTS) as [Position, string][]).map(([position, text]) => {
    const hands = parseRange(text);
    return [position, { hands, width: share(hands) }];
  }),
);
const HEADS_UP: OpenChart = (() => {
  const hands = new Set(
    CLASS_NAMES.map((_, i) => i).filter((i) => HAND_RANK[i]! <= HEADS_UP_WIDTH),
  );
  return { hands, width: share(hands) };
})();

export function openChart(position: Position, playersDealt: number): OpenChart {
  if (playersDealt === 2) return HEADS_UP;
  return CHARTS.get(position) ?? { hands: new Set(), width: 0 };
}
