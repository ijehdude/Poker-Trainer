/**
 * The offline coach: turns an analysis into a few plain sentences.
 *
 * Deterministic and free. Every number it quotes comes from the analysis, and
 * it leads with the one reason that actually decided the spot.
 */

import type { Analysis, Grade, Option, VillainRead } from '@/engine/analyze';
import { describeHolding } from '@/engine/evaluator';
import { CLASS_NAMES, classOf } from '@/engine/combos';
import type { Position } from '@/engine/hand';
import { STYLES } from '@/engine/policy';

export interface Explanation {
  headline: string;
  points: string[];
}

export const POSITION_NAMES: Record<Position, string> = {
  UTG: 'under the gun',
  HJ: 'the hijack',
  CO: 'the cutoff',
  BTN: 'the button',
  SB: 'the small blind',
  BB: 'the big blind',
};

export const percent = (x: number): string => `${Math.round(x * 100)}%`;
export const bigBlinds = (x: number): string =>
  `${Math.abs(x) < 9.95 ? x.toFixed(1) : Math.round(x)}bb`;
const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

/** "calling", "betting 13", "raising to 33". */
export function gerund(option: Pick<Option, 'type' | 'to'>): string {
  switch (option.type) {
    case 'fold': return 'folding';
    case 'check': return 'checking';
    case 'call': return 'calling';
    case 'bet': return `betting ${option.to}`;
    case 'raise': return `raising to ${option.to}`;
  } // prettier-ignore
}

export function optionLabel(
  option: Pick<Option, 'type' | 'to'>,
  a: Pick<Analysis, 'kind' | 'toCall'>,
): string {
  switch (option.type) {
    case 'fold': return 'Fold';
    case 'check': return 'Check';
    case 'call': return a.kind === 'open' ? 'Limp' : `Call ${a.toCall}`;
    case 'bet': return `Bet ${option.to}`;
    case 'raise': return `Raise to ${option.to}`;
  } // prettier-ignore
}

export const handName = (a: Pick<Analysis, 'hero'>): string =>
  CLASS_NAMES[classOf(a.hero[0], a.hero[1])]!;

function headline(a: Analysis, g: Grade): string {
  const did = a.options[g.chosen]!;
  const best = a.options[a.best]!;
  const doing = (o: Option) => (a.kind === 'open' && o.type === 'call' ? 'limping' : gerund(o));
  const sameMove = did.type === best.type;
  switch (g.verdict) {
    case 'best':
      return `${cap(doing(did))} is right.`;
    case 'good':
      return sameMove
        ? `Right play. ${cap(doing(best))} is a touch better.`
        : `${cap(doing(did))} is fine. ${cap(doing(best))} is a touch better.`;
    case 'inaccurate':
      return sameMove
        ? `Right idea, but ${doing(best)} earns ${bigBlinds(g.loss)} more.`
        : `${cap(doing(best))} is better here, by ${bigBlinds(g.loss)}.`;
    case 'mistake':
      return `${cap(doing(best))} was the play. ${cap(doing(did))} gives up ${bigBlinds(g.loss)}.`;
    case 'blunder':
      return `Expensive: ${doing(did)} gives up ${bigBlinds(g.loss)}. ${cap(doing(best))} was the play.`;
  }
}

function opening(a: Analysis, g?: Grade): string[] {
  const { inside, width } = a.chart!;
  const from = a.position === 'UTG' ? 'Under the gun' : `From ${POSITION_NAMES[a.position]}`;
  const range = `the top ${percent(width)} of hands`;
  const did = g && a.options[g.chosen]!;
  const usual = a.options.find((o) => o.type === 'raise');
  if (inside) {
    const first = `${handName(a)} is in the opening range. ${from} you raise ${range} when everyone folds to you.`;
    if (did?.type === 'raise' && usual && did.to > 2 * usual.to && g?.verdict !== 'best') {
      return [
        first,
        `${did.to} is far more than you need. Worse hands fold, and mostly hands that beat you call. Raising to ${usual.to} keeps the worse ones in.`,
      ];
    }
    return [
      first,
      'Raising can win the blinds right away, and it gives you the lead if someone calls. Limping gives up both.',
    ];
  }
  const behind = a.villains.length;
  return [
    `${handName(a)} is outside the opening range. ${from} you raise only ${range}.`,
    `${behind === 1 ? 'One player is' : `${behind} players are`} still to act, and the hands that call or raise you are mostly better than this one.`,
  ];
}

function describeRange(v: VillainRead): string | null {
  if (!v.mix) return null;
  const { strong, topPair, pair, draw, air } = v.mix;
  const parts: [string, number][] = [
    ['two pair or better', strong],
    ['top pair or an overpair', topPair],
    ['a smaller pair', pair],
    ['a draw', draw],
    ['nothing yet', air],
  ];
  const top = parts.sort((x, y) => y[1] - x[1]).filter(([, p]) => p >= 0.12).slice(0, 3); // prettier-ignore
  return `${v.name}’s likely hands: ${top.map(([label, p]) => `${percent(p)} ${label}`).join(', ')}.`;
}

function price(a: Analysis): string {
  const gap = a.equity - a.need;
  const size = `Calling ${a.toCall} to win ${a.pot} needs ${percent(a.need)}.`;
  const holding = a.board.length > 0 ? 'Your hand' : handName(a);
  const wins = `${holding} wins about ${percent(a.equity)} against what they show up with`;
  const folding = a.options[a.best]!.type === 'fold';
  if (folding && gap > -0.03) {
    const why = a.inPosition
      ? 'later bets will push you off it too often'
      : 'you act first on every street and rarely win your full share';
    return `${size} ${wins}, which looks close enough, but ${why}.`;
  }
  if (!folding && gap < 0)
    return `${size} ${wins}. That falls a little short, but the bets you win later when you improve make up for it.`;
  return `${size} ${wins}, ${gap > 0 ? 'so the price is good' : 'so the price is wrong'}.`;
}

/** Mention an opponent's habits only when they are part of the reason. */
function habit(v: VillainRead, best: Option): string | null {
  const relevant =
    (v.style === 'nit' && best.type !== 'call') ||
    (v.style === 'lag' && best.type === 'call') ||
    (v.style === 'station' &&
      (best.type === 'bet' || best.type === 'raise' || best.type === 'check'));
  return relevant ? `${v.name} is a ${STYLES[v.style].name}. ${STYLES[v.style].blurb}` : null;
}

function facingBet(a: Analysis, g: Grade): string[] {
  const v = a.villains[a.focus]!;
  const best = a.options[a.best]!;
  const did = a.options[g.chosen]!;
  const points = [price(a)];
  if (best.type === 'raise') {
    points.push(
      `Raising works because they fold ${percent(best.folds)} of the time, and you still win ${percent(best.called)} when called.`,
    );
  } else if (did.type === 'raise') {
    points.push(
      did.called < 0.08
        ? `They fold to the raise ${percent(did.folds)} of the time, and nothing worse than your hand calls it.`
        : `They fold to the raise ${percent(did.folds)} of the time, and you win only ${percent(did.called)} against the hands that continue.`,
    );
  }
  const range =
    a.street === 'preflop'
      ? `${v.name} gets here with about ${percent(Math.max(v.width, 0.01))} of starting hands.`
      : describeRange(v);
  if (range) points.push(range);
  const note = habit(v, best);
  if (note) points.push(note);
  return points;
}

function betOrCheck(a: Analysis, g: Grade): string[] {
  const best = a.options[a.best]!;
  const did = a.options[g.chosen]!;
  const v = a.villains[a.focus]!;
  const against = a.villains.length > 1 ? 'everyone' : v.name;
  const verb = a.villains.length > 1 ? 'fold' : 'folds';
  const bestBet = a.options
    .filter((o) => o.type === 'bet' || o.type === 'raise')
    .sort((x, y) => y.ev - x.ev)[0];
  const points: string[] = [];

  if (a.board.length >= 3)
    points.push(
      `You have ${describeHolding(a.hero, a.board)}, and win about ${percent(a.equity)} against the hands they can have.`,
    );

  if (best.type === 'check') {
    if (bestBet) {
      points.push(
        bestBet.called < 0.5
          ? `If you bet ${bestBet.to}, ${against} ${verb} ${percent(bestBet.folds)} of the time, but you win only ${percent(bestBet.called)} against the hands that call.`
          : `Betting ${bestBet.to} folds out the hands you already beat. Checking keeps them in.`,
      );
    }
  } else if (did.type === best.type && did.to !== best.to) {
    points.push(
      best.to > did.to
        ? `The bigger size makes more: they fold ${percent(best.folds)} instead of ${percent(did.folds)}, and you win ${percent(best.called)} of the larger pots.`
        : `The smaller size does the same job for less: they fold ${percent(best.folds)} against ${percent(did.folds)} for the bigger bet.`,
    );
  } else {
    points.push(
      best.called >= 0.5
        ? `Worse hands call: ${gerund(best)} gets folds ${percent(best.folds)} of the time, and you win ${percent(best.called)} when called.`
        : best.folds >= 0.3
          ? `This works as a bluff: ${gerund(best)} gets folds ${percent(best.folds)} of the time, and you can still win when called.`
          : `They fold only ${percent(best.folds)} of the time, so do not count on winning right now. The bet is cheap next to the pot, and it keeps the lead for the next card.`,
    );
  }
  const range = describeRange(v);
  if (range && a.villains.length === 1) points.push(range);
  const note = a.villains.length === 1 ? habit(v, best) : null;
  if (note) points.push(note);
  return points;
}

export function explain(a: Analysis, g: Grade): Explanation {
  const points =
    a.kind === 'open' ? opening(a, g) : a.toCall > 0 ? facingBet(a, g) : betOrCheck(a, g);
  return { headline: headline(a, g), points };
}

/** Short answers to the common questions, without the cloud. */
export function answerOffline(question: string, a: Analysis | null, g: Grade | null): string {
  if (!a) return 'Play a hand first, then ask me about your last decision.';
  const q = question.toLowerCase();
  const v = a.villains[a.focus];
  if (a.kind === 'open' && /odds|price|equity|percent|%/.test(q)) {
    return `Nobody has raised, so pot odds do not decide this one. What matters is how often you win the blinds, and how your hand does when someone plays back. ${opening(a)[0]}`;
  }
  if (a.kind === 'open' && /range|have|hold/.test(q)) {
    return 'The players behind you have not acted yet, so they can still have anything. That is why your seat decides how good a hand you need.';
  }
  if (/odds|price|equity|percent|%/.test(q)) {
    return a.toCall > 0
      ? price(a)
      : `Nobody has bet, so there is no price to pay. Your hand wins about ${percent(a.equity)} at showdown.`;
  }
  if (/range|have|hold/.test(q) && v) {
    return (
      describeRange(v) ?? `${v.name} gets here with about ${percent(v.width)} of starting hands.`
    );
  }
  if (/position/.test(q)) {
    return a.inPosition
      ? 'You act last on every street after this, so you see what everyone does before you decide. That makes close hands playable.'
      : 'You act before your opponent on later streets, so they always get to react to you. Play tighter and avoid close calls.';
  }
  if (/siz|how much|big/.test(q)) {
    const bets = a.options.filter((o) => o.type === 'bet' || o.type === 'raise');
    if (bets.length > 0) {
      const sizes = bets
        .map((o) => `${optionLabel(o, a).toLowerCase()} is worth ${bigBlinds(o.ev)}`)
        .join(', ');
      return `Compared with folding, ${sizes}. Bigger bets fold out more hands but get called by stronger ones.`;
    }
  }
  if (g) {
    const e = explain(a, g);
    return [e.headline, ...e.points].join(' ');
  }
  return 'I can explain odds, position, bet sizes, and what they are likely to have. Turn on the cloud coach in Settings for open questions.';
}
