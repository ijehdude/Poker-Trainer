import { beforeEach, describe, expect, it, vi } from 'vitest';
import { answerOffline, explain } from '@/coach/explain';
import { analyze, grade, publicView } from '@/engine/analyze';
import { prettyCards, shuffledDeck } from '@/engine/cards';
import { describeHolding } from '@/engine/evaluator';
import { parseCards } from '@/engine/cards';
import { DRILLS, makeDrill } from '@/engine/drills';
import { act, type Action, dealHand, legal } from '@/engine/hand';
import { startingRanges, updateRanges } from '@/engine/policy';
import { seededRng } from '@/engine/rng';
import { migrateSettings } from '@/store/settings';
import { migrateTable } from '@/store/table';
import { compact, type Decision, type HandRecord, loadHands, replay, saveHand } from '../history';
import { computeStats, findLeaks, lossTrend } from '../stats';

/** Play a hand where the hero always takes `choose`, grading as we go. */
function playHand(seed: number, choose: (toCall: number) => Action['type']): HandRecord {
  const rng = seededRng(seed);
  const deck = shuffledDeck(rng);
  const players = [null, 'nit', 'tag', 'lag', 'station'].map((style, i) => ({
    name: style ?? 'You',
    isHero: i === 0,
    style,
    stack: 200,
  }));
  let hand = dealHand({ players, button: seed % 5, sb: 1, bb: 2, number: seed, deck });
  let ranges = startingRanges(hand);
  const actions: Action[] = [];
  const decisions: Decision[] = [];
  while (!hand.done) {
    const { toCall, canCheck } = legal(hand);
    let action: Action = { type: canCheck ? 'check' : rng() < 0.5 ? 'call' : 'fold' };
    if (hand.toAct === 0) {
      action = { type: choose(toCall) };
      const a = analyze({ hand: publicView(hand, 0), hero: 0, ranges });
      const g = grade(a, action);
      decisions.push({
        step: actions.length,
        street: a.street,
        position: a.position,
        kind: a.kind,
        action,
        verdict: g.verdict,
        loss: g.loss,
        analysis: compact(a),
        grade: g,
      });
    }
    const next = act(hand, action);
    ranges = updateRanges(hand, next, ranges, action);
    actions.push(action);
    hand = next;
  }
  const seat = hand.seats[0]!;
  return {
    id: String(seed),
    at: seed,
    number: seed,
    sb: 1,
    bb: 2,
    button: seed % 5,
    players,
    deck,
    actions,
    decisions,
    net: (seat.stack - 200) / 2,
  };
}

const caller = (toCall: number): Action['type'] => (toCall > 0 ? 'call' : 'check');
const callingHands = Array.from({ length: 30 }, (_, i) => playHand(i + 1, caller));

describe('saved hands', () => {
  beforeEach(() => {
    const data = new Map<string, string>();
    vi.stubGlobal('window', {
      localStorage: {
        getItem: (k: string) => data.get(k) ?? null,
        setItem: (k: string, v: string) => {
          if (v.length > 60_000) throw new Error('QuotaExceededError');
          data.set(k, v);
        },
        removeItem: (k: string) => data.delete(k),
      },
    });
    return () => vi.unstubAllGlobals();
  });

  it('replays to the same result', () => {
    for (const record of callingHands) {
      const states = replay(record);
      const last = states[states.length - 1]!;
      expect(states.length).toBe(record.actions.length + 1);
      expect(last.done).toBe(true);
      expect((last.seats[0]!.stack - 200) / 2).toBe(record.net);
      for (const d of record.decisions) expect(states[d.step]!.toAct).toBe(0);
    }
  });

  it('drops the oldest hands, not the newest, when the browser is full', () => {
    for (const record of callingHands) saveHand(record);
    const kept = loadHands();
    expect(kept.length).toBeGreaterThan(3);
    expect(kept.length).toBeLessThan(30);
    expect(kept[0]!.id).toBe('30');
  });

  it('stays small enough to keep hundreds of hands', () => {
    const size = JSON.stringify(callingHands).length / callingHands.length;
    expect(size * 400).toBeLessThan(4_500_000);
  });
});

describe('stats and leaks', () => {
  it('spots a player who calls everything', () => {
    const stats = computeStats(callingHands);
    expect(stats.hands).toBe(30);
    expect(stats.pfr).toBe(0);
    expect(stats.vpip).toBeGreaterThan(0.6);
    expect(stats.decisions).toBe(Object.values(stats.streets).reduce((s, t) => s + t.total, 0));
    expect(findLeaks(callingHands).map((l) => l.id)).toEqual(
      expect.arrayContaining(['open-loose', 'missed-bets']),
    );
  });

  it('spots a player who folds everything', () => {
    const folding = Array.from({ length: 40 }, (_, i) =>
      playHand(i + 100, (toCall) => (toCall > 0 ? 'fold' : 'check')),
    );
    expect(computeStats(folding).vpip).toBe(0);
    const leaks = findLeaks(folding);
    expect(leaks.map((l) => l.id)).toContain('open-tight');
    expect(leaks.every((l) => l.count <= l.spots && l.cost > 0)).toBe(true);
  });

  it('is quiet with no hands', () => {
    expect(computeStats([]).per100).toBe(0);
    expect(findLeaks([])).toEqual([]);
    expect(lossTrend([])).toEqual([]);
  });
});

describe('moving from the previous version', () => {
  it('keeps preferences and trims a six-handed table', () => {
    expect(migrateSettings({ coachMode: 'cloud', soundEnabled: true, showEquityOverlay: false, tableStyles: ['nit', 'tag', 'lag', 'station', 'balanced'] })).toEqual({
      coachMode: 'cloud', soundEnabled: true, liveNumbers: false, tableStyles: ['nit', 'tag', 'lag', 'station'],
    }); // prettier-ignore
    expect(migrateSettings(null)).toEqual({});
  });

  it('keeps a game in progress, in whole chips', () => {
    const seat = (i: number, stack: number) => ({
      seat: i,
      name: `P${i}`,
      isHero: i === 0,
      style: i ? 'tag' : null,
      stack,
      eliminated: stack === 0,
    });
    const old = {
      active: true,
      status: 'active',
      buttonSeat: 3,
      handsCompleted: 17,
      players: [250.5, 0, 180, 320, 249.5].map((s, i) => seat(i, s)),
    };
    const table = migrateTable(old);
    expect(table).toMatchObject({ button: 3, handsPlayed: 17, status: 'playing' });
    expect(table.players.map((p) => p.stack)).toEqual([251, 0, 180, 320, 250]);
    expect(migrateTable({ ...old, status: 'hero-busted' }).status).toBe('none');
    expect(migrateTable(null).status).toBe('none');
  });
});

describe('coach text', () => {
  it('names holdings the way a player would', () => {
    const say = (hole: string, board: string) =>
      describeHolding(parseCards(hole), parseCards(board));
    expect(say('Ts9s', 'Js 5c 4s')).toBe('a flush draw');
    expect(say('9h8h', '7s 6c 2d')).toBe('an open-ended straight draw');
    expect(say('AhKd', 'Qc Jd 3s')).toBe('a gutshot');
    expect(say('TsTd', '9s 8s 2s')).toBe('a pair of tens with a flush draw');
    expect(say('4h3d', 'Ks Kd Qc Qh As')).toBe('only what is on the board');
    expect(say('7h2d', 'Ks Td 5c')).toBe('king high');
  });

  it('explains every option of every drill without gaps or contradictions', () => {
    for (const { id } of DRILLS) {
      for (let seed = 1; seed <= 6; seed++) {
        const drill = makeDrill(id, seed);
        if (drill.kind === 'odds') {
          expect(drill.choices).toContain(drill.answer);
          expect(new Set(drill.choices).size).toBe(drill.choices.length);
          expect(drill.choices.length).toBeGreaterThanOrEqual(3);
          continue;
        }
        const a = drill.analysis;
        for (const o of a.options) {
          const g = grade(a, { type: o.type, to: o.to });
          const { headline, points } = explain(a, g);
          const text = [headline, ...points].join(' ');
          expect(text, prettyCards(a.hero)).not.toMatch(/undefined|NaN|null|Infinity/);
          expect(points.length).toBeGreaterThanOrEqual(1);
          if (a.options[a.best]!.type === 'fold') expect(text).not.toContain('the price is good');
          if (a.options[a.best]!.type === 'call') expect(text).not.toContain('the price is wrong');
        }
        for (const q of [
          'What are my odds?',
          'What can they have?',
          'Does position matter?',
          'How much should I bet?',
          'Why?',
        ])
          expect(answerOffline(q, a, grade(a, a.options[a.best]!)).length).toBeGreaterThan(20);
      }
    }
  }, 20_000);

  it('does not talk about pot odds before anyone has raised', () => {
    const drill = makeDrill('preflop-open', 3);
    if (drill.kind !== 'spot') throw new Error('expected a hand');
    const a = drill.analysis;
    const answer = answerOffline('What are my odds?', a, grade(a, a.options[a.best]!));
    expect(answer).toContain('Nobody has raised');
    expect(answer).not.toContain('Calling');
  });
});
