/**
 * Saved hands. Only the deck, the seats, and the actions are stored; the
 * rules engine rebuilds every step of the hand from those when it is replayed.
 */

import type { Analysis, Grade, SpotKind, Verdict } from '@/engine/analyze';
import {
  act,
  type Action,
  dealHand,
  type Hand,
  type PlayerConfig,
  type Position,
  type Street,
} from '@/engine/hand';
import { KEYS, read, remove, write } from './storage';

export interface Decision {
  /** Position of this decision in the hand's action list. */
  step: number;
  street: Street;
  position: Position;
  kind: SpotKind;
  action: Action;
  verdict: Verdict;
  /** Big blinds given up. */
  loss: number;
  analysis: Analysis;
  grade: Grade;
}

export interface HandRecord {
  id: string;
  at: number;
  number: number;
  sb: number;
  bb: number;
  button: number;
  players: PlayerConfig[];
  deck: number[];
  actions: Action[];
  decisions: Decision[];
  /** Hero's result in big blinds. */
  net: number;
}

const MAX_HANDS = 400;

export const loadHands = (): HandRecord[] => read<HandRecord[]>(KEYS.hands, []);
export const clearHands = (): void => remove(KEYS.hands);

/** Newest first. If the browser runs out of room, the oldest hands go. */
export function saveHand(record: HandRecord): void {
  let hands = [record, ...loadHands()].slice(0, MAX_HANDS);
  while (!write(KEYS.hands, hands) && hands.length > 1)
    hands = hands.slice(0, Math.floor(hands.length * 0.7));
}

/** Every state of the hand, from the deal to the last action. */
export function replay(record: HandRecord): Hand[] {
  const states = [
    dealHand({
      players: record.players,
      button: record.button,
      sb: record.sb,
      bb: record.bb,
      number: record.number,
      deck: record.deck,
    }),
  ];
  for (const action of record.actions) states.push(act(states[states.length - 1]!, action));
  return states;
}

const round = (x: number) => Math.round(x * 1000) / 1000;

/** Drop what the review screen does not show, so hundreds of hands fit. */
export function compact(a: Analysis): Analysis {
  return {
    ...a,
    equity: round(a.equity),
    need: round(a.need),
    options: a.options.map((o) => ({
      ...o,
      ev: round(o.ev),
      folds: round(o.folds),
      called: round(o.called),
    })),
    villains: a.villains.map((v, i) => ({
      ...v,
      width: round(v.width),
      grid: i === a.focus ? v.grid : '',
      mix: v.mix && {
        strong: round(v.mix.strong),
        topPair: round(v.mix.topPair),
        pair: round(v.mix.pair),
        draw: round(v.mix.draw),
        air: round(v.mix.air),
      },
    })),
  };
}
