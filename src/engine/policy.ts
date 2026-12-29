/**
 * How opponents play.
 *
 * `policyFor` answers one question for all 1,326 holdings at once: in this
 * spot, how often would this style of player fold, continue, or raise? The
 * same answer is used three ways, which is what keeps the coach honest:
 *
 *   1. bots look up their own two cards and act on it
 *   2. when a bot acts, its perceived range is reweighted by it (Bayes)
 *   3. the coach uses it to predict how a bet will be received
 *
 * A policy only ever sees public information plus the player's own cards.
 */

import { readBoard } from './board';
import { COMBO_CLASS, COMBO_COUNT, CLASS_NAMES, type Range, removeCards } from './combos';
import {
  type Action,
  type Hand,
  isLive,
  legal,
  opponentsOf,
  type Position,
  potSize,
  type Seat,
} from './hand';
import { HAND_RANK, openChart } from './preflop';

export type StyleId = 'nit' | 'tag' | 'lag' | 'station' | 'balanced';

export interface Style {
  id: StyleId;
  name: string;
  blurb: string;
  /** How wide they open, relative to the charts. */
  open: number;
  /** Share of weaker opens they limp instead of raising. */
  limp: number;
  /** How wide they call raises. */
  defend: number;
  threeBet: number;
  /** How much of their range they continue with after the flop. */
  sticky: number;
  aggression: number;
  bluff: number;
}

export const STYLES: Record<StyleId, Style> = {
  nit: {
    id: 'nit', name: 'Nit', blurb: 'Waits for big hands. Believe their raises, steal their blinds.',
    open: 0.65, limp: 0.05, defend: 0.6, threeBet: 0.55, sticky: 0.78, aggression: 0.75, bluff: 0.25,
  },
  tag: {
    id: 'tag', name: 'Solid', blurb: 'Tight and aggressive. Bets good hands, gives up bad ones.',
    open: 0.95, limp: 0, defend: 0.9, threeBet: 1, sticky: 0.95, aggression: 1.05, bluff: 0.8,
  },
  lag: {
    id: 'lag', name: 'Maniac', blurb: 'Plays too many hands and bets most of them. Call down lighter.',
    open: 1.6, limp: 0, defend: 1.5, threeBet: 1.8, sticky: 1.08, aggression: 1.35, bluff: 1.8,
  },
  station: {
    id: 'station', name: 'Caller', blurb: 'Hates folding. Value bet relentlessly and never bluff.',
    open: 1.6, limp: 0.7, defend: 2.7, threeBet: 0.35, sticky: 1.38, aggression: 0.45, bluff: 0.2,
  },
  balanced: {
    id: 'balanced', name: 'Regular', blurb: 'Mixes value and bluffs at sensible rates. Few obvious leaks.',
    open: 1, limp: 0, defend: 1, threeBet: 1, sticky: 1, aggression: 1, bluff: 1,
  },
}; // prettier-ignore

export const STYLE_IDS = Object.keys(STYLES) as StyleId[];
export const styleOf = (seat: Pick<Seat, 'style'>): Style =>
  STYLES[(seat.style ?? 'balanced') as StyleId] ?? STYLES.balanced;

export interface Policy {
  /** P(check or call) per holding. */
  passive: Float32Array;
  /** P(bet or raise) per holding. The rest is folding. */
  aggressive: Float32Array;
  /** Where a bet or raise would go to, most likely size first. */
  sizes: { to: number; p: number }[];
}

const clamp = (x: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, x));
/** Smooth step: ~1 when x is well above 0, ~0 when well below. */
const soft = (x: number, width: number) => 1 / (1 + Math.exp(-x / width));

export function policyFor(hand: Hand, seatId: number, range: Range): Policy {
  const policy =
    hand.street === 'preflop'
      ? preflopPolicy(hand, seatId, range)
      : postflopPolicy(hand, seatId, range);
  const rules = legal(hand, seatId);
  if (!rules.canRaise) {
    for (let i = 0; i < COMBO_COUNT; i++) {
      policy.passive[i]! += policy.aggressive[i]!;
      policy.aggressive[i] = 0;
    }
    policy.sizes = [];
  }
  return policy;
}

// ── Preflop ─────────────────────────────────────────────────────────

export interface PreflopStory {
  raises: number;
  limpers: number;
  /** Players who called the latest raise. */
  callers: number;
  /** Position and seat of the latest raiser. */
  raiser: Seat | null;
  opener: Position | null;
}

export function preflopStory(hand: Hand): PreflopStory {
  const story: PreflopStory = { raises: 0, limpers: 0, callers: 0, raiser: null, opener: null };
  for (const e of hand.log) {
    if (e.street !== 'preflop') break;
    if (e.type === 'raise' || e.type === 'bet') {
      story.raises++;
      story.callers = 0;
      story.raiser = hand.seats[e.seat]!;
      story.opener ??= story.raiser.position;
    } else if (e.type === 'call') {
      if (story.raises === 0) story.limpers++;
      else story.callers++;
    }
  }
  return story;
}

/** Acts after everyone else still in, on later streets. */
export function hasPosition(
  hand: Hand,
  seatId: number,
  versus = opponentsOf(hand, seatId),
): boolean {
  const n = hand.seats.length;
  const order = (id: number) => (id - hand.button - 1 + n) % n;
  return versus.every((s) => order(s.id) < order(seatId));
}

/** The size a competent player would raise to before the flop. */
export function preflopRaiseTo(hand: Hand, seatId: number): number {
  const seat = hand.seats[seatId]!;
  const { raises, limpers, callers, raiser } = preflopStory(hand);
  const { minTo, maxTo } = legal(hand, seatId);
  let to: number;
  if (raises === 0) {
    to = hand.bb * ((seat.position === 'SB' ? 3 : 2.5) + limpers);
  } else {
    const inPosition = raiser ? hasPosition(hand, seatId, [raiser]) : false;
    to =
      raises === 1
        ? hand.bet * ((inPosition ? 3 : 4) + callers)
        : hand.bet * (raises === 2 ? 2.3 : 2.2);
  }
  if (to >= maxTo * 0.4) return maxTo;
  return clamp(Math.round(to), minTo, maxTo);
}

const CALL_WIDTH: Record<Position, number> = {
  UTG: 0.08,
  HJ: 0.08,
  CO: 0.09,
  BTN: 0.13,
  SB: 0.08,
  BB: 0.3,
};
const BB_DEFENCE: Partial<Record<Position, number>> = {
  UTG: 0.21,
  HJ: 0.25,
  CO: 0.31,
  BTN: 0.4,
  SB: 0.44,
};
const THREE_BET: Record<Position, number> = {
  UTG: 0.05,
  HJ: 0.06,
  CO: 0.075,
  BTN: 0.1,
  SB: 0.11,
  BB: 0.08,
};

/** Hands nobody folds before the flop: roughly QQ+ and AK. */
const PREMIUM = 0.026;

/** The hand rank that splits off the best `keep` share of a range. */
function cutoff(range: Range, keep: number): number {
  const weight = new Float64Array(CLASS_NAMES.length);
  let total = 0;
  for (let i = 0; i < COMBO_COUNT; i++) {
    weight[COMBO_CLASS[i]!]! += range[i]!;
    total += range[i]!;
  }
  let left = total * keep;
  for (const cls of BY_RANK) {
    left -= weight[cls]!;
    if (left <= 0) return HAND_RANK[cls]!;
  }
  return 1;
}

const BY_RANK = CLASS_NAMES.map((_, i) => i).sort((a, b) => HAND_RANK[a]! - HAND_RANK[b]!);

function preflopPolicy(hand: Hand, seatId: number, range: Range): Policy {
  const seat = hand.seats[seatId]!;
  const style = styleOf(seat);
  const story = preflopStory(hand);
  const { toCall } = legal(hand, seatId);
  const pot = potSize(hand);
  const need = toCall / (pot + toCall);
  const dealt = hand.seats.filter((s) => s.status !== 'out').length;

  // Widths are shares of all starting hands, best hands first.
  let raise: number;
  let play: number;
  let limpShare = 0;
  let bluffShare = 0;

  if (story.raises === 0) {
    const chart = seat.position === 'BB' ? 0.3 : openChart(seat.position, dealt).width;
    const width = clamp(chart * style.open, 0.04, 0.95);
    if (story.limpers > 0 || seat.position === 'BB') {
      raise = width * 0.5;
      play = toCall === 0 ? 1 : clamp(width * (seat.position === 'SB' ? 1.6 : 1.1), 0, 0.95);
    } else {
      raise = play = width;
      limpShare = style.limp;
    }
  } else {
    const mine = hand.log.filter((e) => e.seat === seatId);
    const raiser = story.raiser!;
    const inPosition = hasPosition(hand, seatId, [raiser]);
    if (mine.length > 0) {
      // Already invested: continue with a share of the range they really have.
      const raisedBefore = mine.some((e) => e.type === 'raise');
      const usual = !raisedBefore ? 0.72 : story.raises === 2 ? (inPosition ? 0.58 : 0.55) : 0.56;
      const price = clamp(Math.pow(0.31 / need, 1.1), 0.5, 1.6);
      const keep = clamp(usual * Math.pow(style.defend, 0.45) * price, 0.12, 0.97);
      play = Math.max(PREMIUM, cutoff(range, keep));
      raise = Math.max(0.6 * PREMIUM, cutoff(range, keep * 0.25 * Math.sqrt(style.threeBet)));
      bluffShare = raisedBefore ? 0.12 * style.bluff : 0;
    } else if (story.raises === 1) {
      const deep = Math.min(1, Math.sqrt(20 / Math.max(1, toCall / hand.bb)));
      const opener = story.opener!;
      const base = seat.position === 'BB' ? (BB_DEFENCE[opener] ?? 0.3) : CALL_WIDTH[seat.position];
      const price = clamp(Math.pow(0.3 / need, 1.3), 0.35, 2.4);
      // Defend wider against people known to open too much, tighter against rocks.
      const image = Math.pow(styleOf(raiser).open, 0.45);
      raise = THREE_BET[opener] * style.threeBet;
      play = raise + (base + 0.03 * story.callers) * style.defend * price * deep * image;
      bluffShare = 0.3 * style.bluff;
    } else {
      // Two raises in front and nothing invested: only the top of the deck.
      raise = PREMIUM * Math.sqrt(style.threeBet);
      play = raise + 0.02 * style.defend;
    }
    play = clamp(play, 0.012, 0.95);
  }

  const passive = new Float32Array(COMBO_COUNT);
  const aggressive = new Float32Array(COMBO_COUNT);
  const byClass = CLASS_NAMES.map((name, cls) => {
    const rank = HAND_RANK[cls]!;
    const blur = 0.006 + 0.05 * play * (play < 1 ? 1 : 0);
    const plays = play >= 1 ? 1 : soft(play - rank, blur);
    let raises = soft(raise - rank, 0.004 + 0.05 * raise);
    if (limpShare > 0) raises *= 1 - limpShare * clamp(rank / raise, 0, 1);
    // Bluff-raises come from suited hands just too weak to call.
    const nearMiss = rank > play && rank < play + 0.12 && name.endsWith('s') ? bluffShare : 0;
    const total = Math.max(plays, nearMiss);
    return { total, raises: Math.min(total, Math.max(raises, nearMiss)) };
  });
  for (let i = 0; i < COMBO_COUNT; i++) {
    const { total, raises } = byClass[COMBO_CLASS[i]!]!;
    aggressive[i] = raises;
    passive[i] = toCall === 0 ? 1 - raises : total - raises;
  }
  return { passive, aggressive, sizes: [{ to: preflopRaiseTo(hand, seatId), p: 1 }] };
}

// ── Postflop ────────────────────────────────────────────────────────

/** Did this seat make the last bet or raise on the previous street? */
export function hasInitiative(hand: Hand, seatId: number): boolean {
  for (let i = hand.log.length - 1; i >= 0; i--) {
    const e = hand.log[i]!;
    if (e.street === hand.street) continue;
    if (e.type === 'bet' || e.type === 'raise') return e.seat === seatId;
  }
  return false;
}

/** Turn a share of the pot into a legal street total, jamming when it is close. */
export function betTo(hand: Hand, seatId: number, share: number): number {
  const { minTo, maxTo } = legal(hand, seatId);
  const to = Math.round(potSize(hand) * share);
  return to >= maxTo * 0.7 ? maxTo : clamp(to, minTo, maxTo);
}

export function postflopRaiseTo(hand: Hand, seatId: number): number {
  const { minTo, maxTo } = legal(hand, seatId);
  const to = Math.round(hand.bet * (hasPosition(hand, seatId) ? 3 : 3.5));
  return to >= maxTo * 0.45 ? maxTo : clamp(to, minTo, maxTo);
}

function postflopPolicy(hand: Hand, seatId: number, range: Range): Policy {
  const seat = hand.seats[seatId]!;
  const style = styleOf(seat);
  const { toCall } = legal(hand, seatId);
  const pot = potSize(hand);
  const read = readBoard(hand.board);
  const others = opponentsOf(hand, seatId);
  const rivals = others.length;
  const river = hand.street === 'river';
  // Table image is public: value bet people who call too much, bluff people who fold.
  const caller = Math.max(...others.map((v) => styleOf(v).sticky));

  // Where each holding sits inside this player's own range, weakest = 0.
  const place = new Float32Array(COMBO_COUNT);
  let total = 0;
  for (const i of read.order) total += range[i]!;
  let below = 0;
  for (const i of read.order) {
    const w = range[i]!;
    place[i] = total > 0 ? (below + w / 2) / total : 0.5;
    below += w;
  }

  const passive = new Float32Array(COMBO_COUNT);
  const aggressive = new Float32Array(COMBO_COUNT);

  if (toCall > 0) {
    // Continue often enough that bluffing any two cards is not free money.
    const defence = (pot - toCall) / pot;
    const reraised =
      hand.log.filter((e) => e.street === hand.street && e.type === 'raise').length > 0;
    const bettor = hand.log.findLast(
      (e) => e.street === hand.street && (e.type === 'bet' || e.type === 'raise'),
    );
    const image = bettor
      ? clamp(Math.pow(styleOf(hand.seats[bettor.seat]!).bluff, 0.2), 0.82, 1.14)
      : 1;
    const keep = clamp(
      0.94 * image * defence * style.sticky * (rivals > 1 ? 0.8 : 1) * (reraised ? 0.85 : 1),
      0.05,
      0.97,
    );
    const value = keep * clamp(0.08 + 0.09 * style.aggression, 0.05, 0.3);
    for (const i of read.order) {
      const made = read.made[i]!;
      const draw = read.draw[i]!;
      let stays = soft(place[i]! - (1 - keep), 0.045);
      if (made > 0.95) stays = 1;
      else if (made < 0.3 && draw < 0.08) stays = Math.min(stays, 0.25 * style.sticky);
      const strong = soft(place[i]! - (1 - value), 0.025) * soft(made - 0.8, 0.04) * 0.85;
      const semi = !river && draw >= 0.16 ? 0.12 * style.bluff : 0;
      aggressive[i] = Math.min(stays, Math.max(strong, semi));
      passive[i] = stays - aggressive[i]!;
    }
    return { passive, aggressive, sizes: [{ to: postflopRaiseTo(hand, seatId), p: 1 }] };
  }

  const initiative = hasInitiative(hand, seatId);
  const crowd = 1 + 0.4 * (rivals - 1);
  const value = clamp(
    ((initiative ? 0.5 : 0.36) * Math.sqrt(style.aggression * caller)) / crowd,
    0.04,
    0.75,
  );
  const bluff = (0.34 * style.bluff * (initiative ? 1.3 : 0.6)) / (crowd * crowd * caller ** 4);
  // Players usually check to whoever bet last street.
  const leading =
    !initiative &&
    hand.log.some((e) => e.street !== hand.street && (e.type === 'bet' || e.type === 'raise')) &&
    !hasPosition(hand, seatId);
  const often = clamp(0.62 + 0.2 * style.aggression, 0.5, 0.93) * (leading ? 0.3 : 1);
  for (const i of read.order) {
    const good = soft(place[i]! - (1 - value), 0.035) * soft(read.made[i]! - 0.55, 0.05);
    const weak = soft(0.55 - place[i]!, 0.06) * (river ? 1 : 0.5 + 3 * read.draw[i]!);
    const semi = !river && read.draw[i]! >= 0.16 ? 1.6 : 0;
    aggressive[i] = clamp(
      often * good + bluff * Math.max(weak, semi) * (leading ? 0.3 : 1),
      0,
      0.95,
    );
    passive[i] = 1 - aggressive[i]!;
  }
  const small = river ? 0.15 : 0.7 * (1 - read.wetness);
  const large = river ? 0.35 : 0.3 * read.wetness;
  const sizes = [
    { to: betTo(hand, seatId, 0.33), p: small },
    { to: betTo(hand, seatId, 0.67), p: 1 - small - large },
    { to: betTo(hand, seatId, 1), p: large },
  ].sort((a, b) => b.p - a.p);
  return { passive, aggressive, sizes };
}

// ── Using a policy ──────────────────────────────────────────────────

/** Pick this holding's action from the policy. */
export function chooseAction(
  hand: Hand,
  seatId: number,
  combo: number,
  policy: Policy,
  rng: () => number,
): Action {
  const { canCheck } = legal(hand, seatId);
  const roll = rng();
  if (roll < policy.aggressive[combo]! && policy.sizes.length > 0) {
    let pick = rng();
    const size = policy.sizes.find((s) => (pick -= s.p) < 0) ?? policy.sizes[0]!;
    return { type: hand.bet === 0 ? 'bet' : 'raise', to: size.to };
  }
  if (canCheck) return { type: 'check' };
  return roll < policy.aggressive[combo]! + policy.passive[combo]!
    ? { type: 'call' }
    : { type: 'fold' };
}

/** What a player's range looks like after they take this action. */
export function narrow(range: Range, policy: Policy, action: Action): Range {
  const likelihood =
    action.type === 'bet' || action.type === 'raise' ? policy.aggressive : policy.passive;
  const out = new Float32Array(COMBO_COUNT);
  let max = 0;
  for (let i = 0; i < COMBO_COUNT; i++) {
    // The sliver keeps a surprising play possible instead of emptying the range.
    out[i] = range[i]! * (likelihood[i]! + 0.002);
    if (out[i]! > max) max = out[i]!;
  }
  if (max > 0) for (let i = 0; i < COMBO_COUNT; i++) out[i]! /= max;
  return out;
}

/** Each opponent's perceived range, by seat id. The hero's is not tracked. */
export type Ranges = Record<number, Range>;

export function startingRanges(hand: Hand): Ranges {
  const ranges: Ranges = {};
  for (const s of hand.seats)
    if (isLive(s) && !s.isHero) ranges[s.id] = new Float32Array(COMBO_COUNT).fill(1);
  return ranges;
}

/** Everyone's perceived range after `action`, including any new board cards. */
export function updateRanges(
  before: Hand,
  after: Hand,
  ranges: Ranges,
  action: Action,
  policy?: Policy,
): Ranges {
  const actor = before.toAct;
  const next: Ranges = { ...ranges };
  if (action.type === 'fold') delete next[actor];
  else if (ranges[actor])
    next[actor] = narrow(ranges[actor], policy ?? policyFor(before, actor, ranges[actor]), action);
  if (after.board.length > before.board.length) {
    const dealt = after.board.slice(before.board.length);
    for (const id of Object.keys(next)) next[Number(id)] = removeCards(next[Number(id)]!, dealt);
  }
  return next;
}
