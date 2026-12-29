/**
 * Exact 5–7 card hand evaluator.
 *
 * Each hand reduces to four 13-bit suit masks. Duplicate ranks fall out of
 * XOR/AND of those masks, so there are no per-rank loops or sorting. The
 * result is one integer: a higher score is a better hand, equal scores tie.
 *
 *   score = category << 20 | five 4-bit ranks, most significant first
 */

import { type Card, RANK_CHARS } from './cards';

export const Category = {
  HighCard: 0,
  Pair: 1,
  TwoPair: 2,
  Trips: 3,
  Straight: 4,
  Flush: 5,
  FullHouse: 6,
  Quads: 7,
  StraightFlush: 8,
} as const;

const SIZE = 1 << 13;
const COUNT = new Uint8Array(SIZE);
/** Index of the highest set bit. */
const TOP = new Uint8Array(SIZE);
/** Up to five highest ranks packed into 20 bits, left-aligned. */
const TOP5 = new Uint32Array(SIZE);
/** Rank of the high card of the best straight, or 0 when there is none. */
const STRAIGHT = new Uint8Array(SIZE);

for (let mask = 1; mask < SIZE; mask++) {
  COUNT[mask] = COUNT[mask >> 1]! + (mask & 1);
  TOP[mask] = 31 - Math.clz32(mask);
  let packed = 0;
  let shift = 16;
  for (let r = 12; r >= 0 && shift >= 0; r--) {
    if (mask & (1 << r)) {
      packed |= r << shift;
      shift -= 4;
    }
  }
  TOP5[mask] = packed;
  for (let high = 12; high >= 4; high--) {
    const run = 0b11111 << (high - 4);
    if ((mask & run) === run) {
      STRAIGHT[mask] = high;
      break;
    }
  }
  // The wheel, A-2-3-4-5, plays as a five-high straight.
  const WHEEL = (1 << 12) | 0b1111;
  if (!STRAIGHT[mask] && (mask & WHEEL) === WHEEL) STRAIGHT[mask] = 3;
}

function scoreMasks(c: number, d: number, h: number, s: number, cards: number): number {
  const ranks = c | d | h | s;
  const distinct = COUNT[ranks]!;
  const dups = cards - distinct;

  if (distinct >= 5) {
    const flush =
      COUNT[c]! >= 5 ? c : COUNT[d]! >= 5 ? d : COUNT[h]! >= 5 ? h : COUNT[s]! >= 5 ? s : 0;
    if (flush) {
      if (STRAIGHT[flush]) return (8 << 20) | (STRAIGHT[flush]! << 16);
      // With at most two duplicate ranks, quads and full houses are impossible.
      if (dups < 3) return (5 << 20) | TOP5[flush]!;
    }
    if (STRAIGHT[ranks] && dups < 3) return (4 << 20) | (STRAIGHT[ranks]! << 16);
  }

  if (dups === 0) return TOP5[ranks]!;

  // Ranks held an even number of times (2 or 4).
  const even = ranks ^ (c ^ d ^ h ^ s);

  if (dups === 1) {
    return (1 << 20) | (TOP[even]! << 16) | ((TOP5[ranks ^ even]! >> 4) & 0xfff0);
  }

  const three = ((c & d) | (h & s)) & ((c & h) | (d & s));

  if (dups === 2) {
    if (even) {
      const hi = TOP[even]!;
      const lo = TOP[even ^ (1 << hi)]!;
      return (2 << 20) | (hi << 16) | (lo << 12) | (TOP[ranks ^ even]! << 8);
    }
    return (3 << 20) | (TOP[three]! << 16) | ((TOP5[ranks ^ three]! >> 4) & 0xff00);
  }

  const four = c & d & h & s;
  if (four) {
    const q = TOP[four]!;
    return (7 << 20) | (q << 16) | (TOP[ranks ^ (1 << q)]! << 12);
  }
  if (three) {
    const t = TOP[three]!;
    const rest = (three | even) ^ (1 << t);
    if (rest) return (6 << 20) | (t << 16) | (TOP[rest]! << 12);
  }
  // Three pairs: the best two play, with the best remaining rank as kicker.
  const hi = TOP[even]!;
  const lo = TOP[even ^ (1 << hi)]!;
  return (2 << 20) | (hi << 16) | (lo << 12) | (TOP[ranks ^ (1 << hi) ^ (1 << lo)]! << 8);
}

/** Score any 5, 6, or 7 distinct cards. */
export function scoreHand(cards: readonly Card[]): number {
  const m = [0, 0, 0, 0];
  for (const card of cards) m[card & 3]! |= 1 << (card >> 2);
  return scoreMasks(m[0]!, m[1]!, m[2]!, m[3]!, cards.length);
}

/** Each card's rank bit, in the mask of its own suit only: [suit][card]. */
const SUIT_BITS = [0, 1, 2, 3].map((suit) =>
  Uint16Array.from({ length: 52 }, (_, card) => ((card & 3) === suit ? 1 << (card >> 2) : 0)),
) as [Uint16Array, Uint16Array, Uint16Array, Uint16Array];

/**
 * Score every two-card holding against one board, writing into `out`.
 * Holdings that use a `dead` card (board cards included) get -1.
 */
export function scoreAllCombos(
  board: ArrayLike<Card>,
  comboA: Uint8Array,
  comboB: Uint8Array,
  dead: Uint8Array,
  out: Int32Array,
): void {
  const [bc, bd, bh, bs] = SUIT_BITS;
  let c = 0;
  let d = 0;
  let h = 0;
  let s = 0;
  for (let i = 0; i < board.length; i++) {
    const card = board[i]!;
    c |= bc[card]!;
    d |= bd[card]!;
    h |= bh[card]!;
    s |= bs[card]!;
  }
  const total = board.length + 2;
  for (let i = 0; i < comboA.length; i++) {
    const a = comboA[i]!;
    const b = comboB[i]!;
    out[i] =
      dead[a]! | dead[b]!
        ? -1
        : scoreMasks(
            c | bc[a]! | bc[b]!,
            d | bd[a]! | bd[b]!,
            h | bh[a]! | bh[b]!,
            s | bs[a]! | bs[b]!,
            total,
          );
  }
}

export const categoryOf = (score: number): number => score >> 20;

const SINGULAR = [
  'deuce', 'three', 'four', 'five', 'six', 'seven', 'eight',
  'nine', 'ten', 'jack', 'queen', 'king', 'ace',
]; // prettier-ignore
const plural = (r: number) => (r === 4 ? 'sixes' : `${SINGULAR[r]}s`);

/** "two pair, aces and nines" — how a dealer would announce it. */
export function describeScore(score: number): string {
  const a = (score >> 16) & 15;
  const b = (score >> 12) & 15;
  switch (categoryOf(score)) {
    case Category.StraightFlush:
      return a === 12 ? 'a royal flush' : `a straight flush, ${SINGULAR[a]} high`;
    case Category.Quads:
      return `four ${plural(a)}`;
    case Category.FullHouse:
      return `a full house, ${plural(a)} full of ${plural(b)}`;
    case Category.Flush:
      return `a flush, ${SINGULAR[a]} high`;
    case Category.Straight:
      return `a straight, ${SINGULAR[a]} high`;
    case Category.Trips:
      return `three ${plural(a)}`;
    case Category.TwoPair:
      return `two pair, ${plural(a)} and ${plural(b)}`;
    case Category.Pair:
      return `a pair of ${plural(a)}`;
    default:
      return `${SINGULAR[a]} high`;
  }
}

export const rankName = (rank: number): string => SINGULAR[rank] ?? RANK_CHARS[rank]!;
export const rankPlural = plural;

/** Ranks that would complete a straight, given a mask of ranks held. */
function straightOuts(ranks: number): number {
  let outs = 0;
  for (let r = 0; r < 13; r++) if (!(ranks & (1 << r)) && STRAIGHT[ranks | (1 << r)]) outs++;
  return outs;
}

/** What the player would say they have, draws included. */
export function describeHolding(hole: readonly Card[], board: readonly Card[]): string {
  const cards = [...hole, ...board];
  const score = scoreHand(cards);
  const category = categoryOf(score);
  if (
    board.length === 5 &&
    category === categoryOf(scoreHand(board)) &&
    category > Category.HighCard
  ) {
    const mine = (score >> 12) & 0xff;
    if (mine === ((scoreHand(board) >> 12) & 0xff) && category < Category.Straight)
      return 'only what is on the board';
  }
  if (category >= Category.Straight || board.length === 5) return describeScore(score);

  const maskOf = (cs: readonly Card[]) => cs.reduce((m, c) => m | (1 << (c >> 2)), 0);
  const flushDraw = hole.some((h) => cards.filter((c) => (c & 3) === (h & 3)).length === 4);
  const outs = straightOuts(maskOf(cards));
  // Only count a straight draw the hole cards take part in.
  const straight = outs > straightOuts(maskOf(board)) ? outs : 0;
  const draws = [
    flushDraw && 'a flush draw',
    straight >= 2 ? 'an open-ended straight draw' : straight === 1 && 'a gutshot',
  ].filter(Boolean);
  if (draws.length === 0) return describeScore(score);
  return category === Category.HighCard
    ? draws.join(' and ')
    : `${describeScore(score)} with ${draws.join(' and ')}`;
}
