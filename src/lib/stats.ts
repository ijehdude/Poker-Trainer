/** Playing stats and recurring leaks, computed from saved hands. */

import type { SpotKind, Verdict } from '@/engine/analyze';
import type { DrillCategory } from '@/engine/drills';
import type { ActionType, Street } from '@/engine/hand';
import type { Decision, HandRecord } from './history';

export interface Tally {
  right: number;
  total: number;
}

export interface Stats {
  hands: number;
  decisions: number;
  net: number;
  per100: number;
  vpip: number;
  pfr: number;
  threeBet: Tally;
  accuracy: number;
  /** Big blinds given up per 100 hands. */
  lossPer100: number;
  verdicts: Record<Verdict, number>;
  streets: Record<Street, Tally>;
}

export const isRight = (v: Verdict): boolean => v === 'best' || v === 'good';

export function computeStats(hands: readonly HandRecord[]): Stats {
  const verdicts: Record<Verdict, number> = {
    best: 0,
    good: 0,
    inaccurate: 0,
    mistake: 0,
    blunder: 0,
  };
  const streets: Record<Street, Tally> = {
    preflop: { right: 0, total: 0 },
    flop: { right: 0, total: 0 },
    turn: { right: 0, total: 0 },
    river: { right: 0, total: 0 },
  };
  const threeBet: Tally = { right: 0, total: 0 };
  let net = 0;
  let loss = 0;
  let decisions = 0;
  let vpip = 0;
  let pfr = 0;
  for (const hand of hands) {
    net += hand.net;
    const preflop = hand.decisions.filter((d) => d.street === 'preflop');
    if (preflop.some((d) => d.action.type === 'call' || d.action.type === 'raise')) vpip++;
    if (preflop.some((d) => d.action.type === 'raise')) pfr++;
    for (const d of hand.decisions) {
      decisions++;
      loss += d.loss;
      verdicts[d.verdict]++;
      streets[d.street].total++;
      if (isRight(d.verdict)) streets[d.street].right++;
      if (d.kind === 'vs-open') {
        threeBet.total++;
        if (d.action.type === 'raise') threeBet.right++;
      }
    }
  }
  const n = Math.max(1, hands.length);
  return {
    hands: hands.length,
    decisions,
    net,
    per100: (net / n) * 100,
    vpip: vpip / n,
    pfr: pfr / n,
    threeBet,
    accuracy: decisions > 0 ? (verdicts.best + verdicts.good) / decisions : 0,
    lossPer100: (loss / n) * 100,
    verdicts,
    streets,
  };
}

export interface Leak {
  id: string;
  title: string;
  advice: string;
  drill: DrillCategory;
  /** Times it happened, out of the spots where it could have. */
  count: number;
  spots: number;
  /** Total big blinds it has cost. */
  cost: number;
}

interface Pattern {
  id: string;
  title: string;
  advice: string;
  drill: DrillCategory;
  kinds: SpotKind[];
  streets?: Street[];
  /** What the player did, and what the coach preferred. */
  did: ActionType[];
  shouldHave: ActionType[];
}

const AGGRESSIVE: ActionType[] = ['bet', 'raise'];
const PATTERNS: Pattern[] = [
  {
    id: 'open-loose', title: 'Playing too many hands', drill: 'preflop-open', kinds: ['open'],
    did: ['raise', 'call'], shouldHave: ['fold'],
    advice: 'You enter pots with hands outside the opening range. Fold them, above all from early seats.',
  },
  {
    id: 'open-tight', title: 'Folding hands worth raising', drill: 'preflop-open', kinds: ['open'],
    did: ['fold', 'call'], shouldHave: ['raise'],
    advice: 'You pass on profitable opens. When everyone folds to you late, raise wider.',
  },
  {
    id: 'defend-tight', title: 'Giving up too easily before the flop', drill: 'preflop-defend', kinds: ['vs-open', 'vs-3bet', 'vs-4bet'],
    did: ['fold'], shouldHave: ['call', 'raise'],
    advice: 'You fold to raises with hands that have the price to continue, often in the big blind.',
  },
  {
    id: 'defend-loose', title: 'Calling raises with weak hands', drill: 'preflop-defend', kinds: ['vs-open', 'vs-3bet', 'vs-4bet'],
    did: ['call', 'raise'], shouldHave: ['fold'],
    advice: 'A raise means a stronger range than usual. Hands that look fine often do poorly against it.',
  },
  {
    id: 'missed-bets', title: 'Checking when you should bet', drill: 'cbet', kinds: ['cbet', 'barrel', 'checked-to', 'lead'],
    did: ['check'], shouldHave: AGGRESSIVE,
    advice: 'You let worse hands see cards for free. Bet when worse hands will call or better ones will fold.',
  },
  {
    id: 'bad-bets', title: 'Betting into better hands', drill: 'turn-barrel', kinds: ['cbet', 'barrel', 'checked-to', 'lead'],
    did: AGGRESSIVE, shouldHave: ['check'],
    advice: 'Some of your bets only get called when you are behind. Check medium hands and reach showdown.',
  },
  {
    id: 'overfold', title: 'Folding too much to bets', drill: 'river-bluffcatch', kinds: ['vs-bet', 'vs-raise'],
    did: ['fold'], shouldHave: ['call', 'raise'],
    advice: 'You had the price and let it go. Compare your chance of winning with the pot odds first.',
  },
  {
    id: 'overcall', title: 'Paying off too often', drill: 'river-bluffcatch', kinds: ['vs-bet', 'vs-raise'],
    did: ['call', 'raise'], shouldHave: ['fold'],
    advice: 'You call bets without the odds to do it. Ask which worse hands would really bet like this.',
  },
]; // prettier-ignore

const SIZING = {
  id: 'sizing', title: 'Right move, wrong size', drill: 'cbet' as DrillCategory,
  advice: 'You bet when you should, but the amount leaves money behind. Size up for value against callers.',
}; // prettier-ignore

export function findLeaks(hands: readonly HandRecord[]): Leak[] {
  const all = hands.flatMap((h) => h.decisions);
  const leaks = PATTERNS.map((p): Leak => {
    const spots = all.filter((d) => p.kinds.includes(d.kind));
    const hits = spots.filter(
      (d) =>
        !isRight(d.verdict) && p.did.includes(d.action.type) && p.shouldHave.includes(bestType(d)),
    );
    return {
      id: p.id,
      title: p.title,
      advice: p.advice,
      drill: p.drill,
      count: hits.length,
      spots: spots.length,
      cost: sum(hits),
    };
  });
  const sized = all.filter(
    (d) => AGGRESSIVE.includes(d.action.type) && bestType(d) === d.action.type,
  );
  const off = sized.filter((d) => !isRight(d.verdict));
  leaks.push({ ...SIZING, count: off.length, spots: sized.length, cost: sum(off) });
  return leaks.filter((l) => l.count >= 2).sort((a, b) => b.cost - a.cost);
}

const bestType = (d: Decision): ActionType => d.analysis.options[d.analysis.best]!.type;
const sum = (ds: Decision[]) => ds.reduce((s, d) => s + d.loss, 0);

/** Average big blinds given up per hand, in even blocks from oldest to newest. */
export function lossTrend(
  hands: readonly HandRecord[],
  blocks = 8,
): { hands: number; loss: number }[] {
  const oldest = [...hands].reverse();
  const size = Math.max(5, Math.ceil(oldest.length / blocks));
  const out: { hands: number; loss: number }[] = [];
  for (let i = 0; i < oldest.length; i += size) {
    const block = oldest.slice(i, i + size);
    if (block.length < size / 2 && out.length > 0) break;
    out.push({
      hands: i + block.length,
      loss:
        block.reduce((s, h) => s + h.decisions.reduce((t, d) => t + d.loss, 0), 0) / block.length,
    });
  }
  return out;
}
