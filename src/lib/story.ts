/** Retells a hand in words, for drills and replays. */

import { prettyCards } from '@/engine/cards';
import { type Hand, type LogEntry, STREETS, type Street } from '@/engine/hand';

export function sentence(hand: Hand, e: LogEntry): string {
  const seat = hand.seats[e.seat]!;
  const you = seat.isHero;
  const who = you ? 'You' : seat.name;
  const s = you ? '' : 's';
  const raises =
    e.street === 'preflop'
      ? hand.log.filter((x) => x.street === 'preflop' && x.type === 'raise')
      : [];
  switch (e.type) {
    case 'fold':
      return `${who} fold${s}`;
    case 'check':
      return `${who} check${s}`;
    case 'call':
      return e.street === 'preflop' &&
        (raises.length === 0 || hand.log.indexOf(e) < hand.log.indexOf(raises[0]!))
        ? `${who} just call${s}`
        : `${who} call${s}`;
    case 'bet':
      return `${who} bet${s} ${e.to}`;
    case 'raise':
      return `${who} raise${s} to ${e.to}`;
  }
}

const boardAt = (hand: Hand, street: Street) =>
  hand.board.slice(0, { preflop: 0, flop: 3, turn: 4, river: 5 }[street]);

/** One entry per street reached, leaving out the folds that change nothing. */
export function storyOf(hand: Hand): { street: Street; title: string; lines: string[] }[] {
  const reached = STREETS.slice(0, STREETS.indexOf(hand.street) + 1);
  return reached.map((street) => {
    const entries = hand.log.filter((e) => e.street === street);
    const folds = entries.filter((e) => e.type === 'fold' && e.seat !== 0);
    const lines = entries.filter((e) => !folds.includes(e)).map((e) => sentence(hand, e));
    if (lines.length === 0 && folds.length > 0) lines.push('Everyone folds to you');
    const cards = boardAt(hand, street);
    const newest = street === 'flop' ? cards : cards.slice(-1);
    const name = street[0]!.toUpperCase() + street.slice(1);
    return { street, title: cards.length > 0 ? `${name}: ${prettyCards(newest)}` : name, lines };
  });
}

/** What just happened, in one short line. */
export function lastEvent(hand: Hand): string {
  const e = [...hand.log]
    .reverse()
    .find((x) => x.seat !== 0 && x.type !== 'fold' && x.street === hand.street);
  return e
    ? sentence(hand, e)
    : hand.street === 'preflop'
      ? 'Everyone folds to you'
      : 'You act first';
}
