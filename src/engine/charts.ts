/** Preflop charts read straight out of the coach, so they always agree with it. */

import { analyze, publicView } from './analyze';
import { formatCard } from './cards';
import { CLASS_COUNT, sampleCombo } from './combos';
import { type Action, type Position, positionsFor } from './hand';
import { HAND_RANK, openChart } from './preflop';
import { buildSpot } from './setup';

export type ChartMove = 'raise' | 'call' | 'fold';
export type ChartRequest =
  | { kind: 'open'; position: Position }
  | { kind: 'defend'; position: Position; opener: Position };

const PLAYERS = 6;
/** Preflop order of action at a full table. */
export const ACTION_ORDER: readonly Position[] = ['UTG', 'HJ', 'CO', 'BTN', 'SB', 'BB'];

export function buildChart(request: ChartRequest): ChartMove[] {
  if (request.kind === 'open') {
    const { hands } = openChart(request.position, PLAYERS);
    return Array.from({ length: CLASS_COUNT }, (_, i) => (hands.has(i) ? 'raise' : 'fold'));
  }
  const { position, opener } = request;
  if (
    !positionsFor(PLAYERS).includes(position) ||
    ACTION_ORDER.indexOf(opener) >= ACTION_ORDER.indexOf(position)
  ) {
    throw new Error(`${position} cannot face an open from ${opener}`);
  }
  const actions: Action[] = ACTION_ORDER.slice(0, ACTION_ORDER.indexOf(position)).map((p) =>
    p === opener ? { type: 'raise', to: p === 'SB' ? 6 : 5 } : { type: 'fold' },
  );
  return Array.from({ length: CLASS_COUNT }, (_, cls) => {
    // Nobody needs the engine to know what to do with the bottom of the deck.
    if (HAND_RANK[cls]! > 0.9) return 'fold';
    const cards = sampleCombo(cls).map(formatCard).join('');
    const { hand, ranges } = buildSpot({ position, cards, players: PLAYERS, actions });
    const a = analyze({ hand: publicView(hand, 0), hero: 0, ranges });
    const type = a.options[a.best]!.type;
    return type === 'raise' || type === 'call' ? type : 'fold';
  });
}
