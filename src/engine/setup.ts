/** Helpers to build exact spots, for tests, drills, charts, and the home page. */

import { type Card, parseCards } from './cards';
import { act, type Action, dealHand, type Hand, type Position, positionsFor } from './hand';
import { type Ranges, startingRanges, type StyleId, updateRanges } from './policy';

export interface Spot {
  hand: Hand;
  ranges: Ranges;
}

/** Order a deck so the given cards come out where they are wanted. */
export function stackedDeck(
  holes: readonly (readonly Card[])[],
  board: readonly Card[],
  rest: readonly Card[],
): Card[] {
  const front = [...holes.flat(), ...board];
  const used = new Set(front);
  return [...rest.filter((c) => !used.has(c)), ...front.reverse()];
}

export interface SpotConfig {
  /** Hero's position; the hero always sits in seat 0. */
  position: Position;
  cards: string;
  board?: string;
  players?: number;
  /** Opponent styles clockwise from the hero. */
  styles?: StyleId[];
  names?: string[];
  stack?: number;
  /** Everyone's actions in order, the hero's included. */
  actions: (Action | Action['type'])[];
}

const FULL = Array.from({ length: 52 }, (_, i) => i);

/** Deal a known spot at 1/2 blinds and play the listed actions. */
export function buildSpot(cfg: SpotConfig): Spot {
  const n = cfg.players ?? 5;
  const hero = parseCards(cfg.cards);
  const board = parseCards(cfg.board ?? '');
  const spare = FULL.filter((c) => !hero.includes(c) && !board.includes(c));
  const holes = [hero, ...Array.from({ length: n - 1 }, (_, i) => spare.slice(i * 2, i * 2 + 2))];
  const seatOfPosition = positionsFor(n).indexOf(cfg.position);
  if (seatOfPosition < 0) throw new Error(`No ${cfg.position} with ${n} players`);
  let hand = dealHand({
    players: holes.map((_, i) => ({
      name: i === 0 ? 'You' : (cfg.names?.[i - 1] ?? `Seat ${i + 1}`),
      isHero: i === 0,
      style: i === 0 ? null : (cfg.styles?.[i - 1] ?? 'balanced'),
      stack: cfg.stack ?? 200,
    })),
    button: (n - seatOfPosition) % n,
    sb: 1,
    bb: 2,
    number: 1,
    deck: stackedDeck(holes, board, FULL),
  });
  let ranges = startingRanges(hand);
  for (const step of cfg.actions) {
    const action = typeof step === 'string' ? { type: step } : step;
    const next = act(hand, action);
    ranges = updateRanges(hand, next, ranges, action);
    hand = next;
  }
  return { hand, ranges };
}
