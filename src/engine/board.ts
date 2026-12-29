/**
 * Reads a board from every holding's point of view: how strong each of the
 * 1,326 holdings is right now, and how often the next card makes it strong.
 * Generic by design: no hand-written "outs" rules, just enumeration.
 */

import { type Card, rankOf } from './cards';
import { COMBO_A, COMBO_B, COMBO_COUNT, type Range } from './combos';
import { Category, categoryOf, scoreAllCombos, scoreHand } from './evaluator';

export interface BoardRead {
  /** Showdown score per holding, -1 if it uses a board card. */
  scores: Int32Array;
  /** Share of other holdings this one beats now (0–1). */
  made: Float32Array;
  /** Chance the next card turns a non-strong holding into a strong one. */
  draw: Float32Array;
  /** `made` with credit for draws: how much the holding wants to continue. */
  strength: Float32Array;
  /** Playable holdings, weakest `strength` first. */
  order: Uint16Array;
  /** 0 bone dry … 1 soaking wet. */
  wetness: number;
}

const STRONG = 0.85;
const DRAW_CREDIT = [0, 0, 0, 1.75, 1.1, 0]; // by board size

const cache = new Map<string, BoardRead>();

export function readBoard(board: readonly Card[]): BoardRead {
  const key = [...board].sort((a, b) => a - b).join();
  const hit = cache.get(key);
  if (hit) return hit;

  const dead = new Uint8Array(52);
  for (const c of board) dead[c] = 1;
  const scores = new Int32Array(COMBO_COUNT);
  scoreAllCombos(board, COMBO_A, COMBO_B, dead, scores);

  const live: number[] = [];
  for (let i = 0; i < COMBO_COUNT; i++) if (scores[i]! >= 0) live.push(i);
  const sorted = Int32Array.from(live, (i) => scores[i]!).sort();
  const made = new Float32Array(COMBO_COUNT);
  for (const i of live) {
    made[i] =
      (lowerBound(sorted, scores[i]!) + lowerBound(sorted, scores[i]! + 1)) / 2 / live.length;
  }

  const draw = new Float32Array(COMBO_COUNT);
  let wetness = 0;
  if (board.length < 5) {
    const next = new Int32Array(COMBO_COUNT);
    for (let card = 0; card < 52; card++) {
      if (dead[card]) continue;
      dead[card] = 1;
      scoreAllCombos([...board, card], COMBO_A, COMBO_B, dead, next);
      const order = next.filter((s) => s >= 0).sort();
      const bar = order[Math.floor(order.length * STRONG)]!;
      for (const i of live) if (next[i]! >= bar && made[i]! < STRONG) draw[i]!++;
      dead[card] = 0;
    }
    const seen = 52 - board.length - 2;
    let drawing = 0;
    for (const i of live) {
      draw[i]! /= seen;
      if (draw[i]! >= 0.16) drawing++;
    }
    wetness = Math.min(1, drawing / live.length / 0.3);
  }

  const strength = new Float32Array(COMBO_COUNT);
  const credit = DRAW_CREDIT[board.length]!;
  for (const i of live)
    strength[i] = Math.max(made[i]!, Math.min(0.96, made[i]! + credit * draw[i]!));
  const order = Uint16Array.from(live.sort((a, b) => strength[a]! - strength[b]!));

  const read = { scores, made, draw, strength, order, wetness };
  if (cache.size > 40) cache.delete(cache.keys().next().value!);
  cache.set(key, read);
  return read;
}

function lowerBound(sorted: Int32Array, value: number): number {
  let lo = 0;
  let hi = sorted.length;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (sorted[mid]! < value) lo = mid + 1;
    else hi = mid;
  }
  return lo;
}

export type HoldingKind = 'strong' | 'topPair' | 'pair' | 'draw' | 'air';
export const HOLDING_KINDS: readonly HoldingKind[] = ['strong', 'topPair', 'pair', 'draw', 'air'];

/** What a player would call this holding: ignores help that is all on the board. */
export function holdingKind(board: readonly Card[], combo: number, read: BoardRead): HoldingKind {
  const a = rankOf(COMBO_A[combo]!);
  const b = rankOf(COMBO_B[combo]!);
  const ranks = board.map(rankOf);
  const top = Math.max(...ranks);
  const category = categoryOf(read.scores[combo]!);
  const shared = board.length === 5 ? categoryOf(scoreHand(board)) : -1;
  const boardPaired = new Set(ranks).size < ranks.length;

  if (category >= Category.Trips && category > shared) return 'strong';
  const hits = (ranks.includes(a) ? 1 : 0) + (ranks.includes(b) ? 1 : 0);
  if (category === Category.TwoPair && a !== b && hits === 2 && !boardPaired) return 'strong';
  if (a === b) return a > top ? 'topPair' : 'pair';
  if (hits > 0)
    return ranks.includes(a) && a === top
      ? 'topPair'
      : b === top && ranks.includes(b)
        ? 'topPair'
        : 'pair';
  return read.draw[combo]! >= 0.16 ? 'draw' : 'air';
}

export type Mix = Record<HoldingKind, number>;

/** Break a range down by kind of holding. Shares add up to 1. */
export function rangeMix(range: Range, board: readonly Card[]): Mix {
  const read = readBoard(board);
  const mix: Mix = { strong: 0, topPair: 0, pair: 0, draw: 0, air: 0 };
  let total = 0;
  for (let i = 0; i < COMBO_COUNT; i++) {
    const w = range[i]!;
    if (w <= 0 || read.scores[i]! < 0) continue;
    mix[holdingKind(board, i, read)] += w;
    total += w;
  }
  if (total > 0) for (const kind of HOLDING_KINDS) mix[kind] /= total;
  return mix;
}
