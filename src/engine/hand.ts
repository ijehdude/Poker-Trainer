/**
 * No-Limit Hold'em rules as pure functions: `dealHand` → `act` → … → done.
 *
 * Everything is in whole chips. Every call returns a new `Hand`; nothing is
 * mutated. Covers blinds, minimum raises, short all-ins that do not reopen
 * the betting, side pots, uncalled-bet refunds, odd chips, and heads-up play.
 */

import { type Card, shuffledDeck } from './cards';
import { scoreHand } from './evaluator';

export type Street = 'preflop' | 'flop' | 'turn' | 'river';
export type Position = 'UTG' | 'HJ' | 'CO' | 'BTN' | 'SB' | 'BB';
export type ActionType = 'fold' | 'check' | 'call' | 'bet' | 'raise';

export const STREETS: readonly Street[] = ['preflop', 'flop', 'turn', 'river'];

export interface Action {
  type: ActionType;
  /** Bets and raises only: the total to have in front of you this street. */
  to?: number;
}

export interface Seat {
  id: number;
  name: string;
  isHero: boolean;
  /** Opponent style id; null for the hero. */
  style: string | null;
  stack: number;
  startStack: number;
  cards: readonly [Card, Card] | null;
  /** in: can still bet · allin · folded · out: not dealt in */
  status: 'in' | 'allin' | 'folded' | 'out';
  /** Chips put in on this street. */
  street: number;
  /** Chips put in this hand. */
  total: number;
  /** Has acted since the last full bet or raise. */
  acted: boolean;
  position: Position;
  last: { type: ActionType; to: number } | null;
}

export interface LogEntry {
  seat: number;
  street: Street;
  type: ActionType;
  /** Street total after the action. */
  to: number;
  /** Chips added by the action. */
  paid: number;
  /** Pot before the action. */
  pot: number;
}

export interface Payout {
  seat: number;
  amount: number;
}

export interface Hand {
  number: number;
  button: number;
  sb: number;
  bb: number;
  seats: Seat[];
  /** Undealt cards; the next one is last. */
  deck: Card[];
  board: Card[];
  street: Street;
  /** Highest street total anyone has in. */
  bet: number;
  /** Size of the last full bet or raise. */
  raiseSize: number;
  toAct: number;
  log: LogEntry[];
  done: boolean;
  payouts: Payout[];
  /** Hands turned over at showdown. */
  shown: number[];
}

export interface PlayerConfig {
  name: string;
  isHero: boolean;
  style: string | null;
  stack: number;
}

export interface DealConfig {
  players: readonly PlayerConfig[];
  button: number;
  sb: number;
  bb: number;
  number: number;
  /** Supply a full deck to replay a hand exactly. */
  deck?: readonly Card[];
  rng?: () => number;
}

export interface Legal {
  toCall: number;
  canCheck: boolean;
  canRaise: boolean;
  /** Smallest and largest legal street totals for a bet or raise. */
  minTo: number;
  maxTo: number;
  /** True when nobody has bet, so aggression is a "bet" and not a "raise". */
  opening: boolean;
}

const EARLY: readonly Position[] = ['UTG', 'HJ', 'CO'];

/** Position names clockwise from the button. Short tables lose UTG first. */
export function positionsFor(players: number): Position[] {
  if (players === 2) return ['BTN', 'BB'];
  return ['BTN', 'SB', 'BB', ...EARLY.slice(EARLY.length - (players - 3))];
}

export function dealHand(cfg: DealConfig): Hand {
  const deck = cfg.deck ? [...cfg.deck] : shuffledDeck(cfg.rng ?? Math.random);
  const n = cfg.players.length;
  const order: number[] = [];
  for (let i = 0; i < n; i++) {
    const id = (cfg.button + i) % n;
    if (cfg.players[id]!.stack > 0) order.push(id);
  }
  if (order.length < 2) throw new Error('A hand needs at least two players with chips');

  const names = positionsFor(order.length);
  const seats: Seat[] = cfg.players.map((p, id) => {
    const dealt = p.stack > 0;
    return {
      id,
      name: p.name,
      isHero: p.isHero,
      style: p.style,
      stack: p.stack,
      startStack: p.stack,
      cards: dealt ? ([deck.pop()!, deck.pop()!] as const) : null,
      status: dealt ? 'in' : 'out',
      street: 0,
      total: 0,
      acted: false,
      position: dealt ? names[order.indexOf(id)]! : 'BTN',
      last: null,
    };
  });

  const hand: Hand = {
    number: cfg.number,
    button: order[0]!,
    sb: cfg.sb,
    bb: cfg.bb,
    seats,
    deck,
    board: [],
    street: 'preflop',
    bet: cfg.bb,
    raiseSize: cfg.bb,
    toAct: -1,
    log: [],
    done: false,
    payouts: [],
    shown: [],
  };

  // Heads-up, the button posts the small blind and acts first.
  const headsUp = order.length === 2;
  const bbIndex = headsUp ? 1 : 2;
  pay(seats[order[headsUp ? 0 : 1]!]!, cfg.sb);
  pay(seats[order[bbIndex]!]!, cfg.bb);
  advance(hand, order[(bbIndex + 1) % order.length]!);
  return hand;
}

export function potSize(hand: Hand): number {
  return hand.seats.reduce((sum, s) => sum + s.total, 0);
}

export const isLive = (seat: Seat): boolean => seat.status === 'in' || seat.status === 'allin';

/** Everyone still contesting the pot except `seatId`. */
export const opponentsOf = (hand: Hand, seatId: number): Seat[] =>
  hand.seats.filter((s) => s.id !== seatId && isLive(s));

/** Does this seat still owe a decision on the current street? */
export function owesAction(hand: Hand, seat: Seat): boolean {
  if (seat.status !== 'in') return false;
  if (seat.street < hand.bet) return true;
  if (seat.acted) return false;
  // Nothing to decide when everybody else is all-in for no more than you have in.
  return hand.seats.some((s) => s.id !== seat.id && s.status === 'in');
}

export function legal(hand: Hand, seatId = hand.toAct): Legal {
  const seat = hand.seats[seatId];
  if (hand.done || !seat) {
    return { toCall: 0, canCheck: false, canRaise: false, minTo: 0, maxTo: 0, opening: false };
  }
  const toCall = Math.min(seat.stack, Math.max(0, hand.bet - seat.street));
  const maxTo = seat.street + seat.stack;
  const someoneCanRespond = hand.seats.some((s) => s.id !== seatId && s.status === 'in');
  return {
    toCall,
    canCheck: toCall === 0,
    // After a short all-in, players who already acted may call but not re-raise.
    canRaise: !seat.acted && maxTo > hand.bet && someoneCanRespond,
    minTo: Math.min(maxTo, hand.bet + hand.raiseSize),
    maxTo,
    opening: hand.bet === 0,
  };
}

/** Put chips in for one action without moving the hand on. */
export function commit(hand: Hand, seatId: number, action: Action): Hand {
  const next = clone(hand);
  const seat = next.seats[seatId]!;
  const rules = legal(hand, seatId);
  const pot = potSize(hand);
  const before = seat.street;
  let type = action.type;

  if (type === 'fold') {
    seat.status = 'folded';
  } else if (type === 'check') {
    if (!rules.canCheck) throw new Error('Cannot check when facing a bet');
  } else if (type === 'call') {
    if (rules.toCall === 0) throw new Error('Nothing to call');
    pay(seat, rules.toCall);
  } else {
    if (!rules.canRaise) throw new Error('Cannot bet or raise here');
    const to = Math.max(rules.minTo, Math.min(rules.maxTo, Math.round(action.to ?? rules.minTo)));
    type = rules.opening ? 'bet' : 'raise';
    pay(seat, to - seat.street);
    const size = to - hand.bet;
    if (size >= hand.raiseSize) {
      next.raiseSize = size;
      for (const s of next.seats) s.acted = false;
    }
    next.bet = to;
  }

  seat.acted = true;
  seat.last = { type, to: seat.street };
  next.log.push({
    seat: seatId,
    street: hand.street,
    type,
    to: seat.street,
    paid: seat.street - before,
    pot,
  });
  return next;
}

/** Apply the current player's action and move to the next decision. */
export function act(hand: Hand, action: Action): Hand {
  if (hand.done) throw new Error('The hand is over');
  const next = commit(hand, hand.toAct, action);
  advance(next, (hand.toAct + 1) % next.seats.length);
  return next;
}

// ── Internals ───────────────────────────────────────────────────────

function clone(hand: Hand): Hand {
  return {
    ...hand,
    seats: hand.seats.map((s) => ({ ...s })),
    deck: [...hand.deck],
    board: [...hand.board],
    log: [...hand.log],
    payouts: [...hand.payouts],
  };
}

function pay(seat: Seat, chips: number): void {
  const paid = Math.min(chips, seat.stack);
  seat.stack -= paid;
  seat.street += paid;
  seat.total += paid;
  if (seat.stack === 0) seat.status = 'allin';
}

function findActor(hand: Hand, from: number): number {
  for (let i = 0; i < hand.seats.length; i++) {
    const id = (from + i) % hand.seats.length;
    if (owesAction(hand, hand.seats[id]!)) return id;
  }
  return -1;
}

function advance(hand: Hand, from: number): void {
  if (hand.seats.filter(isLive).length === 1) return finish(hand);
  hand.toAct = findActor(hand, from);
  while (hand.toAct === -1) {
    if (hand.street === 'river') return finish(hand);
    hand.street = STREETS[STREETS.indexOf(hand.street) + 1]!;
    for (let i = hand.street === 'flop' ? 3 : 1; i > 0; i--) hand.board.push(hand.deck.pop()!);
    hand.bet = 0;
    hand.raiseSize = hand.bb;
    for (const s of hand.seats) {
      s.street = 0;
      s.acted = false;
      if (s.status === 'in') s.last = null;
    }
    hand.toAct = findActor(hand, (hand.button + 1) % hand.seats.length);
  }
}

export interface Pot {
  amount: number;
  eligible: number[];
}

/** Main pot first, then side pots, from what each seat has put in. */
export function buildPots(seats: readonly Seat[]): Pot[] {
  const pots: Pot[] = [];
  const levels = [...new Set(seats.map((s) => s.total).filter((t) => t > 0))].sort((a, b) => a - b);
  let floor = 0;
  for (const level of levels) {
    const payers = seats.filter((s) => s.total >= level);
    const amount = (level - floor) * payers.length;
    const eligible = payers.filter(isLive).map((s) => s.id);
    const last = pots[pots.length - 1];
    if (last && last.eligible.join() === eligible.join()) last.amount += amount;
    else pots.push({ amount, eligible });
    floor = level;
  }
  return pots;
}

function finish(hand: Hand): void {
  hand.done = true;
  hand.toAct = -1;

  // Chips nobody matched go straight back; they were never at risk.
  const byTotal = [...hand.seats].sort((a, b) => b.total - a.total);
  const uncalled = byTotal[0]!.total - byTotal[1]!.total;
  if (uncalled > 0) {
    byTotal[0]!.total -= uncalled;
    byTotal[0]!.stack += uncalled;
  }

  const live = hand.seats.filter(isLive);
  const won = new Map<number, number>();
  if (live.length === 1) {
    won.set(live[0]!.id, potSize(hand));
  } else {
    hand.shown = live.map((s) => s.id);
    const score = new Map(live.map((s) => [s.id, scoreHand([...s.cards!, ...hand.board])]));
    const n = hand.seats.length;
    const fromButton = (id: number) => (id - hand.button - 1 + n) % n;
    for (const pot of buildPots(hand.seats)) {
      const best = Math.max(...pot.eligible.map((id) => score.get(id)!));
      const winners = pot.eligible
        .filter((id) => score.get(id) === best)
        .sort((a, b) => fromButton(a) - fromButton(b));
      const share = Math.floor(pot.amount / winners.length);
      const odd = pot.amount - share * winners.length;
      // Odd chips go one each to the first winners left of the button.
      winners.forEach((id, i) => won.set(id, (won.get(id) ?? 0) + share + (i < odd ? 1 : 0)));
    }
  }
  for (const [seat, amount] of won) {
    hand.seats[seat]!.stack += amount;
    hand.payouts.push({ seat, amount });
  }
}
