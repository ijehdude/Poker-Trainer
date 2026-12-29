import { describe, expect, it } from 'vitest';
import { parseCards } from '../cards';
import { categoryOf, describeScore, scoreHand } from '../evaluator';
import { CLASS_COMBOS, CLASS_NAMES, classOf, parseRange } from '../combos';

const score = (cards: string) => scoreHand(parseCards(cards));

describe('evaluator', () => {
  it('counts every 5-card hand exactly', () => {
    const counts = new Array<number>(9).fill(0);
    const hand = [0, 0, 0, 0, 0];
    for (hand[0] = 0; hand[0]! < 48; hand[0]!++)
      for (hand[1] = hand[0]! + 1; hand[1]! < 49; hand[1]!++)
        for (hand[2] = hand[1]! + 1; hand[2]! < 50; hand[2]!++)
          for (hand[3] = hand[2]! + 1; hand[3]! < 51; hand[3]!++)
            for (hand[4] = hand[3]! + 1; hand[4]! < 52; hand[4]!++)
              counts[categoryOf(scoreHand(hand))]!++;
    // high card, pair, two pair, trips, straight, flush, full house, quads, straight flush
    expect(counts).toEqual([1302540, 1098240, 123552, 54912, 10200, 5108, 3744, 624, 40]);
  });

  it.each([
    ['As Ks Qs Js Ts 2d 3c', 'a royal flush'],
    ['5h 4h 3h 2h Ah Kd Kc', 'a straight flush, five high'],
    ['9c 9d 9h 9s Kd Kc Kh', 'four nines'],
    ['8c 8d 8h 7s 7d 7c 2h', 'a full house, eights full of sevens'],
    ['Kc Kd Qh Qs Jd Jc 9h', 'two pair, kings and queens'],
    ['Ad 2c 3h 4s 5d Kh Kc', 'a straight, five high'],
    ['Ah Kh 9h 4h 2h 2c 2d', 'a flush, ace high'],
    ['Ac Kd 9h 7s 4d 3c 2h', 'ace high'],
  ])('%s is %s', (cards, name) => expect(describeScore(score(cards))).toBe(name));

  it('uses kickers, and only the ones that play', () => {
    expect(score('As Ad Kc 9d 5h 3c 2s')).toBeGreaterThan(score('As Ad Qc 9d 5h 3c 2s'));
    expect(score('As Ad Kc Qd Jh 3c 2s')).toBe(score('As Ad Kc Qd Jh 4c 2s'));
    // Three pairs: the kicker is the best card outside the top two pairs.
    expect(score('Ac Ad Kh Ks Qd Qc 2h')).toBe(score('Ac Ad Kh Ks Qd 3c 2h'));
  });
});

describe('starting hands', () => {
  it('sorts the deck into 169 classes of the right size', () => {
    expect(CLASS_NAMES.length).toBe(169);
    expect([CLASS_NAMES[0], CLASS_NAMES[1], CLASS_NAMES[13], CLASS_NAMES[168]]).toEqual([
      'AA',
      'AKs',
      'AKo',
      '22',
    ]);
    CLASS_NAMES.forEach((name, i) =>
      expect(CLASS_COMBOS[i]).toBe(name.length === 2 ? 6 : name.endsWith('s') ? 4 : 12),
    );
    const [a, b] = parseCards('9h Ts') as [number, number];
    expect(CLASS_NAMES[classOf(a, b)]).toBe('T9o');
  });

  it('expands chart notation', () => {
    const names = (text: string) => [...parseRange(text)].map((i) => CLASS_NAMES[i]).sort();
    expect(names('QQ+')).toEqual(['AA', 'KK', 'QQ']);
    expect(names('KTo+')).toEqual(['KJo', 'KQo', 'KTo']);
    expect(names('76s-54s, A5s')).toEqual(['54s', '65s', '76s', 'A5s']);
  });
});
