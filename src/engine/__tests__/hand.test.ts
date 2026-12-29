import { describe, expect, it } from 'vitest';
import { parseCards } from '../cards';
import { seededRng } from '../rng';
import {
  act,
  type Action,
  buildPots,
  dealHand,
  type Hand,
  legal,
  positionsFor,
  potSize,
} from '../hand';

const deal = (
  stacks: number[],
  opts: { button?: number; holes?: string[]; board?: string } = {},
): Hand => {
  let deck: number[] | undefined;
  if (opts.holes) {
    const front = [...opts.holes.flatMap((h) => parseCards(h)), ...parseCards(opts.board ?? '')];
    const rest = Array.from({ length: 52 }, (_, i) => i).filter((c) => !front.includes(c));
    deck = [...rest, ...front.reverse()];
  }
  return dealHand({
    players: stacks.map((stack, i) => ({ name: `P${i}`, isHero: i === 0, style: null, stack })),
    button: opts.button ?? 0,
    sb: 1,
    bb: 2,
    number: 1,
    deck,
    rng: seededRng(7),
  });
};
const play = (hand: Hand, ...actions: (Action | Action['type'])[]) =>
  actions.reduce((h, a) => act(h, typeof a === 'string' ? { type: a } : a), hand);
const raise = (to: number): Action => ({ type: 'raise', to });
const bet = (to: number): Action => ({ type: 'bet', to });

describe('seats and blinds', () => {
  it('names positions from the button, dropping UTG first at short tables', () => {
    expect(positionsFor(6)).toEqual(['BTN', 'SB', 'BB', 'UTG', 'HJ', 'CO']);
    expect(positionsFor(5)).toEqual(['BTN', 'SB', 'BB', 'HJ', 'CO']);
    expect(positionsFor(2)).toEqual(['BTN', 'BB']);
  });

  it('skips busted seats and posts blinds', () => {
    const h = deal([200, 0, 200, 200, 200]);
    expect(h.seats.map((s) => s.total)).toEqual([0, 0, 1, 2, 0]);
    expect(h.seats[4]!.position).toBe('CO');
    expect(h.toAct).toBe(4);
  });

  it('heads-up: the button posts small, acts first preflop and last after', () => {
    let h = deal([200, 200]);
    expect(h.seats.map((s) => s.total)).toEqual([1, 2]);
    expect(h.toAct).toBe(0);
    h = play(h, 'call', 'check');
    expect([h.street, h.toAct]).toEqual(['flop', 1]);
  });
});

describe('betting', () => {
  it('gives the big blind its option', () => {
    const h = play(deal([200, 200, 200]), 'call', 'call');
    expect([h.street, h.toAct, legal(h).canCheck, legal(h).canRaise]).toEqual([
      'preflop',
      2,
      true,
      true,
    ]);
    expect(play(h, 'check').street).toBe('flop');
  });

  it('requires a raise to be at least the size of the last one', () => {
    const h = play(deal([200, 200, 200]), raise(6));
    expect(legal(h).minTo).toBe(10);
    expect(play(h, raise(7)).bet).toBe(10);
  });

  it('lets players call a short all-in but not re-raise over it', () => {
    // Button makes it 20, small blind is all-in for 25: not a full raise.
    const h = play(deal([200, 25, 200]), raise(20), raise(25), 'fold');
    expect(h.toAct).toBe(0);
    expect(legal(h)).toMatchObject({ toCall: 5, canRaise: false });
  });

  it('refuses illegal actions', () => {
    const h = deal([200, 200, 200]);
    expect(() => play(h, 'check')).toThrow();
    expect(() => play(play(h, 'call', 'call', 'check'), 'call')).toThrow();
  });
});

describe('settling up', () => {
  it('returns an uncalled bet and does not count it as won', () => {
    const h = play(deal([200, 200, 200]), raise(100), 'fold', 'fold');
    expect(h.payouts).toEqual([{ seat: 0, amount: 5 }]);
    expect(h.seats.map((s) => s.stack)).toEqual([203, 199, 198]);
    expect(h.shown).toEqual([]);
  });

  it('pays main and side pots to different winners', () => {
    const h = play(
      deal([50, 100, 200], { holes: ['As Ah', 'Ks Kh', 'Qs Qh'], board: '2c 7d 9h 3c 4d' }),
      raise(50), raise(100), 'call',
    ); // prettier-ignore
    expect(h.payouts).toEqual([
      { seat: 0, amount: 150 },
      { seat: 1, amount: 100 },
    ]);
    expect(h.seats.map((s) => s.stack)).toEqual([150, 100, 100]);
  });

  it('splits ties and gives the odd chip to the first winner left of the button', () => {
    const h = play(
      deal([200, 200, 200], { holes: ['As Kd', 'Ac Kh', '2s 7h'], board: 'Ad Ks 9h 4c 3d' }),
      raise(5), 'call', 'call', 'check', 'fold', bet(10), 'call', 'check', 'check',
    ); // prettier-ignore
    expect(h.street === 'river' || h.done).toBe(true);
    const done = h.done ? h : play(h, 'check', 'check');
    expect(done.payouts.reduce((s, p) => s + p.amount, 0)).toBe(35);
    expect(done.payouts).toEqual([
      { seat: 1, amount: 18 },
      { seat: 0, amount: 17 },
    ]);
  });

  it('never folds a folded player into a pot', () => {
    const h = play(deal([200, 200, 200]), raise(6), 'call', 'fold');
    expect(buildPots(h.seats)).toEqual([{ amount: 14, eligible: [0, 1] }]);
  });
});

it('conserves chips and always finishes, over 4,000 random hands', () => {
  const rng = seededRng(2026);
  for (let n = 0; n < 4000; n++) {
    const stacks = Array.from(
      { length: 2 + Math.floor(rng() * 5) },
      () => 1 + Math.floor(rng() ** 2 * 400),
    );
    const chips = stacks.reduce((a, b) => a + b);
    let h = dealHand({
      players: stacks.map((stack, i) => ({ name: '', isHero: i === 0, style: null, stack })),
      button: Math.floor(rng() * stacks.length), sb: 1, bb: 2, number: n, rng,
    }); // prettier-ignore
    let steps = 0;
    while (!h.done) {
      expect(++steps).toBeLessThan(200);
      const l = legal(h);
      const roll = rng();
      const passive: Action = { type: l.canCheck ? 'check' : 'call' };
      const next: Action =
        roll < 0.15 && !l.canCheck
          ? { type: 'fold' }
          : roll < 0.45 && l.canRaise
            ? { type: 'raise', to: l.minTo + Math.floor(rng() ** 3 * (l.maxTo - l.minTo + 1)) }
            : passive;
      h = act(h, next);
      const inPlay = h.done ? 0 : potSize(h);
      expect(h.seats.reduce((s, p) => s + p.stack, 0) + inPlay).toBe(chips);
      expect(h.seats.every((s) => s.stack >= 0 && Number.isInteger(s.stack))).toBe(true);
    }
    expect(h.payouts.reduce((s, p) => s + p.amount, 0)).toBe(potSize(h));
  }
});

it('never changes an earlier state of the hand', () => {
  const rng = seededRng(5);
  for (let n = 0; n < 200; n++) {
    const players = Array.from({ length: 5 }, (_, i) => ({
      name: `P${i}`,
      isHero: i === 0,
      style: null,
      stack: 60,
    }));
    let hand = dealHand({ players, button: n % 5, sb: 1, bb: 2, number: n, rng });
    const states: [Hand, string][] = [];
    while (!hand.done) {
      states.push([hand, JSON.stringify(hand)]);
      const { canCheck, canRaise, maxTo, opening } = legal(hand);
      const shove = canRaise && rng() < 0.2;
      hand = act(
        hand,
        shove
          ? { type: opening ? 'bet' : 'raise', to: maxTo }
          : { type: canCheck ? 'check' : 'call' },
      );
    }
    for (const [state, before] of states) expect(JSON.stringify(state)).toBe(before);
  }
});
