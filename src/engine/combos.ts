/**
 * The 1,326 two-card holdings and the 169 strategic classes they fall into.
 * A `Range` is one weight per holding; weight 0 means "can't have it".
 */

import { type Card, RANK_CHARS, makeCard, rankOf, suitOf } from './cards';

export const COMBO_COUNT = 1326;
export const CLASS_COUNT = 169;

export type Range = Float32Array;

export const COMBO_A = new Uint8Array(COMBO_COUNT);
export const COMBO_B = new Uint8Array(COMBO_COUNT);
/** Class (0–168) of each combo. */
export const COMBO_CLASS = new Uint8Array(COMBO_COUNT);
const COMBO_INDEX = new Int16Array(52 * 52).fill(-1);

/**
 * Classes are laid out as the familiar 13×13 grid, row-major from AA.
 * Suited hands sit above the diagonal, offsuit hands below it.
 */
export function classOf(a: Card, b: Card): number {
  const hi = Math.max(rankOf(a), rankOf(b));
  const lo = Math.min(rankOf(a), rankOf(b));
  const row = 12 - hi;
  const col = 12 - lo;
  return suitOf(a) === suitOf(b) ? row * 13 + col : col * 13 + row;
}

{
  let i = 0;
  for (let a = 0; a < 52; a++) {
    for (let b = a + 1; b < 52; b++) {
      COMBO_A[i] = a;
      COMBO_B[i] = b;
      COMBO_CLASS[i] = classOf(a, b);
      COMBO_INDEX[a * 52 + b] = i;
      COMBO_INDEX[b * 52 + a] = i;
      i++;
    }
  }
}

export const comboIndex = (a: Card, b: Card): number => COMBO_INDEX[a * 52 + b]!;

export const CLASS_NAMES: readonly string[] = Array.from({ length: CLASS_COUNT }, (_, i) => {
  const row = Math.floor(i / 13);
  const col = i % 13;
  const r = RANK_CHARS[12 - row]!;
  const c = RANK_CHARS[12 - col]!;
  return row === col ? r + r : col > row ? `${r}${c}s` : `${c}${r}o`;
});

const CLASS_BY_NAME = new Map(CLASS_NAMES.map((name, i) => [name, i]));

export function classByName(name: string): number {
  const i = CLASS_BY_NAME.get(name);
  if (i === undefined) throw new Error(`Not a starting hand: "${name}"`);
  return i;
}

/** Holdings per class: 6 for pairs, 4 suited, 12 offsuit. */
export const CLASS_COMBOS = new Uint8Array(CLASS_COUNT);
for (let i = 0; i < COMBO_COUNT; i++) CLASS_COMBOS[COMBO_CLASS[i]!]!++;

/** One concrete holding of a class, for charts and examples. */
export function sampleCombo(cls: number): [Card, Card] {
  const name = CLASS_NAMES[cls]!;
  const hi = RANK_CHARS.indexOf(name[0]!);
  const lo = RANK_CHARS.indexOf(name[1]!);
  return [makeCard(hi, 3), makeCard(lo, name[2] === 's' ? 3 : 2)];
}

export const fullRange = (): Range => new Float32Array(COMBO_COUNT).fill(1);

/** Zero every holding that uses one of these cards. */
export function removeCards(range: Range, cards: Iterable<Card>): Range {
  const dead = new Uint8Array(52);
  for (const c of cards) dead[c] = 1;
  const out = Float32Array.from(range);
  for (let i = 0; i < COMBO_COUNT; i++) {
    if (dead[COMBO_A[i]!] || dead[COMBO_B[i]!]) out[i] = 0;
  }
  return out;
}

export function rangeWeight(range: ArrayLike<number>): number {
  let sum = 0;
  for (let i = 0; i < range.length; i++) sum += range[i]!;
  return sum;
}

/**
 * Expand chart notation into class ids: "77+", "A2s+", "KTo+", "T9s", "76s-54s".
 * "+" raises the kicker (or the pair); a dash walks both ranks down together.
 */
export function parseRange(text: string): Set<number> {
  const out = new Set<number>();
  for (const token of text.split(/[\s,]+/).filter(Boolean)) {
    const [from, to] = token.replace('+', '').split('-') as [string, string?];
    const hi = RANK_CHARS.indexOf(from[0]!);
    const lo = RANK_CHARS.indexOf(from[1]!);
    const kind = from[2] ?? '';
    const add = (h: number, l: number) =>
      out.add(classByName(RANK_CHARS[h]! + RANK_CHARS[l]! + kind));
    if (to) {
      const end = RANK_CHARS.indexOf(to[0]!);
      for (let step = 0; hi - step >= end; step++) add(hi - step, lo - step);
    } else if (!token.endsWith('+')) {
      add(hi, lo);
    } else if (hi === lo) {
      for (let r = hi; r <= 12; r++) add(r, r);
    } else {
      for (let l = lo; l < hi; l++) add(hi, l);
    }
  }
  return out;
}
