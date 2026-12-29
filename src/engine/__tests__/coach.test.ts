import { describe, expect, it } from 'vitest';
import { analyze, type Analysis, grade, publicView, verdictFor } from '../analyze';
import type { Action, ActionType } from '../hand';
import { buildSpot, type SpotConfig } from '../setup';

const raise = (to: number): Action => ({ type: 'raise', to });
const bet = (to: number): Action => ({ type: 'bet', to });
const look = (cfg: SpotConfig, chosen?: Action): Analysis => {
  const { hand, ranges } = buildSpot(cfg);
  expect(hand.toAct).toBe(0);
  return analyze({ hand: publicView(hand, 0), hero: 0, ranges, chosen });
};
const bestMove = (a: Analysis): ActionType => a.options[a.best]!.type;
const ev = (a: Analysis, type: ActionType) =>
  Math.max(...a.options.filter((o) => o.type === type).map((o) => o.ev));
const verdict = (cfg: SpotConfig, action: Action) => grade(look(cfg, action), action).verdict;

/** Hero opens the button, the big blind 3-bets. */
const vs3bet = (cards: string): SpotConfig => ({
  position: 'BTN', cards, actions: ['fold', 'fold', raise(5), 'fold', raise(18)],
}); // prettier-ignore
const headsUpPot = (position: 'BTN' | 'BB', cards: string, board: string, actions: SpotConfig['actions'], villain: 'nit' | 'station' | 'lag' | 'balanced' = 'balanced'): SpotConfig => ({
  position, cards, board, styles: [villain, villain, villain, villain],
  actions: position === 'BTN' ? ['fold', 'fold', raise(5), 'fold', 'call', ...actions] : ['fold', 'fold', raise(5), 'fold', 'call', ...actions],
}); // prettier-ignore

describe('what the old coach got wrong', () => {
  it.each(['7s2h', 'Qs7h', 'Ts6h', 'Ks4h', '9s5h'])('folding %s to a 3-bet is right', (cards) => {
    expect(verdict(vs3bet(cards), { type: 'fold' })).toBe('best');
  });
  it.each(['AsAh', 'KsKh', 'QsQh', 'AsKs'])('folding %s to a 3-bet is a blunder', (cards) => {
    expect(verdict(vs3bet(cards), { type: 'fold' })).toBe('blunder');
  });

  it.each(['7s2h', '9s4h', 'Js3h', '8s3h'])(
    'checking %s for free in the big blind is right',
    (cards) => {
      const cfg: SpotConfig = { position: 'BB', cards, actions: ['fold', 'call', 'fold', 'fold'] };
      expect(verdict(cfg, { type: 'check' })).toBe('best');
    },
  );

  it('cares about bet size', () => {
    // The nuts on the river against someone who calls too much.
    const nuts = headsUpPot(
      'BTN',
      'AsKs',
      'Qs Js Ts 4d 2c',
      ['check', 'check', 'check', 'check', 'check'],
      'station',
    );
    const evs = [2, 11].map((to) => { const a = look(nuts, bet(to)); return a.options[grade(a, bet(to)).chosen]!.ev; }); // prettier-ignore
    expect(evs[1]).toBeGreaterThan(evs[0]! + 0.5);
    const air = headsUpPot(
      'BTN',
      '7s6s',
      'Ac Kd Jh 9c 2d',
      ['check', 'check', 'check', 'check', 'check'],
      'station',
    );
    expect(verdict(air, bet(190))).toBe('blunder');
  });

  it('calls a nut flush draw getting the right price', () => {
    const cfg = headsUpPot('BTN', 'Ah5h', 'Kh 9h 2c 3s 7d', [bet(8)]);
    const a = look(cfg);
    expect(a.need).toBeCloseTo(8 / (11 + 8 + 8), 3);
    expect(verdict(cfg, { type: 'fold' })).not.toBe('best');
    expect(ev(a, 'call')).toBeGreaterThan(0);
  });
});

describe('preflop', () => {
  const open = (position: 'HJ' | 'CO' | 'BTN', cards: string): SpotConfig => ({
    position, cards, actions: position === 'HJ' ? [] : position === 'CO' ? ['fold'] : ['fold', 'fold'],
  }); // prettier-ignore
  it('follows the opening charts', () => {
    expect(bestMove(look(open('HJ', 'KsJs')))).toBe('raise');
    expect(bestMove(look(open('HJ', 'Ks8h')))).toBe('fold');
    expect(bestMove(look(open('BTN', 'Ks8h')))).toBe('raise');
    expect(verdict(open('HJ', '7s2h'), raise(5))).toBe('blunder');
    expect(verdict(open('CO', 'AsAh'), { type: 'fold' })).toBe('blunder');
    // Limping a good hand is worse than raising it, never better.
    expect(verdict(open('BTN', 'AsQh'), { type: 'call' })).not.toBe('best');
  });

  it('defends the big blind wider against late position than early', () => {
    const vs = (opener: 'HJ' | 'BTN', cards: string) =>
      ev(
        look({
          position: 'BB',
          cards,
          actions:
            opener === 'HJ'
              ? [raise(5), 'fold', 'fold', 'fold']
              : ['fold', 'fold', raise(5), 'fold'],
        }),
        'call',
      );
    for (const cards of ['Ks9h', 'Qs8s', 'Jh9h'])
      expect(vs('BTN', cards)).toBeGreaterThan(vs('HJ', cards));
    expect(vs('BTN', '7s2h')).toBeLessThan(0);
  });
});

describe('after the flop', () => {
  const river = 'Ac 8d 5h 3s Jc';
  it('is exact on the river: calling EV is pot odds against their range', () => {
    const a = look(headsUpPot('BTN', 'AsTh', river, ['check', 'check', 'check', 'check', bet(8)]));
    expect(ev(a, 'call')).toBeCloseTo((a.equity * (a.pot + a.toCall) - a.toCall) / a.bb, 2);
  });

  it('never folds the nuts and never pays off with nothing', () => {
    const facing = ['check', 'check', 'check', 'check', bet(8)] as SpotConfig['actions'];
    expect(verdict(headsUpPot('BTN', 'JsJh', river, facing), { type: 'fold' })).toBe('blunder');
    expect(verdict(headsUpPot('BTN', '7s6h', river, facing), { type: 'call' })).toMatch(
      /mistake|blunder/,
    );
  });

  it('bluffs people who fold and value bets people who call', () => {
    const checked = ['check', 'check', 'check', 'check', 'check'] as SpotConfig['actions'];
    const bluff = (v: 'nit' | 'station') => { const a = look(headsUpPot('BTN', '7s6h', river, checked, v)); return ev(a, 'bet') - ev(a, 'check'); }; // prettier-ignore
    const value = (v: 'nit' | 'station') => { const a = look(headsUpPot('BTN', 'AsJh', river, checked, v)); return ev(a, 'bet') - ev(a, 'check'); }; // prettier-ignore
    expect(bluff('nit')).toBeGreaterThan(bluff('station'));
    expect(bluff('station')).toBeLessThan(0);
    expect(value('station')).toBeGreaterThan(value('nit'));
  });

  it('respects a tight player’s raise more than a wild one’s', () => {
    const raised = (v: 'nit' | 'lag') =>
      look(headsUpPot('BTN', 'AsTh', 'Ac 8d 5h', ['check', bet(7), raise(24)], v));
    expect(raised('nit').equity).toBeLessThan(raised('lag').equity);
  });
});

describe('fair play', () => {
  const cfg = headsUpPot('BTN', 'AsTh', 'Ac 8d 5h', ['check']);
  it('gives the same answer every time', () => expect(look(cfg)).toEqual(look(cfg)));

  it('never sees the opponents’ cards or the deck', () => {
    const { hand } = buildSpot(cfg);
    const view = publicView(hand, 0);
    expect(view.deck).toEqual([]);
    expect(view.seats.filter((s) => s.cards).map((s) => s.id)).toEqual([0]);
  });

  it('grades by share of the pot, but never waves through a big loss', () => {
    expect([0.02, 0.2, 0.5, 1.5, 3].map((loss) => verdictFor(loss, 6))).toEqual([
      'best',
      'good',
      'inaccurate',
      'mistake',
      'blunder',
    ]);
    expect(verdictFor(4.5, 300)).toBe('mistake');
    expect(verdictFor(12, 300)).toBe('blunder');
  });
});

describe('opening sizes', () => {
  const open = (cards: string, to: number, stack = 200) => {
    const spot = buildSpot({ position: 'BTN', cards, stack, actions: ['fold', 'fold'] });
    const action = { type: 'raise', to } as const;
    const a = analyze({
      hand: publicView(spot.hand, 0),
      hero: 0,
      ranges: spot.ranges,
      chosen: action,
    });
    return grade(a, action).verdict;
  };

  it('accepts any normal size', () => {
    for (const cards of ['AhAd', 'AsJd', 'Ks9d', 'Ts9c'])
      for (const to of [4, 5, 6])
        expect(['best', 'good'], `${cards} to ${to}`).toContain(open(cards, to));
  });

  it('does not teach shoving deep stacks, even with aces', () => {
    for (const cards of ['AhAd', 'KsKc', 'AsKs', 'Ts9c'])
      expect(open(cards, 200), cards).toBe('blunder');
  });

  it('still lets short stacks shove', () => {
    for (const cards of ['AhAd', 'AsJd', '8h8d'])
      expect(['best', 'good'], cards).toContain(open(cards, 20, 20));
  });
});
