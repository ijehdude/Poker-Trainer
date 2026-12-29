/**
 * The coach's brain: what is each option worth in this spot?
 *
 * EVs are in big blinds, relative to folding right now (so folding is 0).
 * For every candidate action we ask each opponent's policy how their current
 * range would respond, split it into folds, calls, and raises, and score the
 * hero's hand against the part that continues. After the flop, showdowns are
 * enumerated over every remaining board, so there is no sampling noise and
 * the same spot always gets the same verdict.
 *
 * What is approximate: betting on later streets is not searched. It is folded
 * into `realize`, an adjustment measured from simulated hands. On the river
 * there is nothing left to approximate except the opponents themselves.
 */

import { type Mix, rangeMix } from './board';
import { type Card } from './cards';
import {
  CLASS_COUNT, COMBO_A, COMBO_B, COMBO_CLASS, COMBO_COUNT, CLASS_COMBOS, classOf, comboIndex, type Range, rangeWeight, removeCards,
} from './combos'; // prettier-ignore
import { scoreAllCombos, scoreHand } from './evaluator';
import {
  type Action, type ActionType, commit, type Hand, isLive, legal, opponentsOf, owesAction, type Position, potSize, type Street,
} from './hand'; // prettier-ignore
import {
  betTo, hasInitiative, hasPosition, policyFor, postflopRaiseTo, preflopRaiseTo, preflopStory, type Ranges, styleOf, type StyleId,
} from './policy'; // prettier-ignore
import { CLASS_EQUITY, HAND_RANK, openChart, PLAYABILITY } from './preflop';
import { seededRng } from './rng';

export type SpotKind =
  | 'open' | 'vs-limp' | 'bb-option' | 'vs-open' | 'vs-3bet' | 'vs-4bet'
  | 'cbet' | 'barrel' | 'checked-to' | 'lead' | 'vs-bet' | 'vs-raise'; // prettier-ignore

export interface Option {
  type: ActionType;
  /** Street total after the action; 0 for folding and checking. */
  to: number;
  /** In big blinds, relative to folding. */
  ev: number;
  /** Chance everyone folds (bets and raises). */
  folds: number;
  /** Hero's equity against the hands that continue. */
  called: number;
}

export interface VillainRead {
  seat: number;
  name: string;
  style: StyleId;
  position: Position;
  /** Share of all holdings still in their range. */
  width: number;
  /** One digit 0–9 per starting-hand class: how much of it they still have. */
  grid: string;
  mix: Mix | null;
}

export interface Analysis {
  kind: SpotKind;
  street: Street;
  position: Position;
  hero: [Card, Card];
  board: Card[];
  options: Option[];
  best: number;
  /** Share of the pot the hero wins at showdown against the live ranges. */
  equity: number;
  /** Equity needed for a call to break even right now. */
  need: number;
  pot: number;
  toCall: number;
  bb: number;
  inPosition: boolean;
  chart: { inside: boolean; width: number; headsUp: boolean } | null;
  villains: VillainRead[];
  /** Index into `villains`: whoever the decision is mostly about. */
  focus: number;
}

/** Strip everything the hero cannot see. The coach only ever gets this. */
export function publicView(hand: Hand, hero: number): Hand {
  return {
    ...hand,
    deck: [],
    seats: hand.seats.map((s) => (s.id === hero ? s : { ...s, cards: null })),
  };
}

// ── Showdowns ───────────────────────────────────────────────────────

/** Hero's results against one opponent range, on every remaining board. */
interface Field {
  mean: number;
  /** Per board, filled in only when several opponents have to be combined. */
  boards: () => Float32Array;
}

const DEAD = 3;

/** One fixed set of boards for multiway preflop pots, scored once and reused. */
const sample = (() => {
  const COUNT = 600;
  let scores: Int32Array[] | null = null;
  return (): Int32Array[] => {
    if (scores) return scores;
    const rng = seededRng(600);
    const deck = Array.from({ length: 52 }, (_, c) => c);
    scores = Array.from({ length: COUNT }, () => {
      const dead = new Uint8Array(52);
      for (let i = 0; i < 5; i++) {
        const j = i + Math.floor(rng() * (52 - i));
        [deck[i], deck[j]] = [deck[j]!, deck[i]!];
        dead[deck[i]!] = 1;
      }
      const out = new Int32Array(COMBO_COUNT);
      scoreAllCombos(deck.slice(0, 5), COMBO_A, COMBO_B, dead, out);
      return out;
    });
    return scores;
  };
})();

class Showdown {
  private table: Uint8Array | null = null;
  private count = 0;
  private readonly cls: number;

  constructor(
    private readonly hero: readonly [Card, Card],
    private readonly board: readonly Card[],
  ) {
    this.cls = classOf(hero[0], hero[1]);
  }

  /** Outcome of hero vs. every holding on every board: 0 loss, 1 tie, 2 win. */
  private outcomes(): Uint8Array {
    if (this.table) return this.table;
    const rows = this.board.length === 0 ? this.sampledRows() : this.enumeratedRows();
    this.count = rows.length;
    const table = new Uint8Array(rows.length * COMBO_COUNT);
    rows.forEach(({ scores, mine }, r) => {
      const base = r * COMBO_COUNT;
      for (let i = 0; i < COMBO_COUNT; i++) {
        const s = scores[i]!;
        table[base + i] = s < 0 ? DEAD : s < mine ? 2 : s === mine ? 1 : 0;
      }
    });
    return (this.table = table);
  }

  private sampledRows(): { scores: Int32Array; mine: number }[] {
    const me = comboIndex(this.hero[0], this.hero[1]);
    // Boards that use one of the hero's cards cannot happen.
    return sample().filter((scores) => scores[me]! >= 0).map((scores) => ({ scores, mine: scores[me]! })); // prettier-ignore
  }

  private enumeratedRows(): { scores: Int32Array; mine: number }[] {
    const known = new Set([...this.hero, ...this.board]);
    const deck = Array.from({ length: 52 }, (_, c) => c).filter((c) => !known.has(c));
    const missing = 5 - this.board.length;
    const runouts =
      missing === 0
        ? [[]]
        : missing === 1
          ? deck.map((c) => [c])
          : deck.flatMap((a, i) => deck.slice(i + 1).map((b) => [a, b]));
    const dead = new Uint8Array(52);
    for (const c of known) dead[c] = 1;
    return runouts.map((extra) => {
      const board = [...this.board, ...extra];
      const scores = new Int32Array(COMBO_COUNT);
      for (const c of extra) dead[c] = 1;
      scoreAllCombos(board, COMBO_A, COMBO_B, dead, scores);
      for (const c of extra) dead[c] = 0;
      return { scores, mine: scoreHand([...this.hero, ...board]) };
    });
  }

  field(range: Range): Field {
    const known = [...this.hero, ...this.board];
    let max = 0;
    for (let i = 0; i < COMBO_COUNT; i++) if (range[i]! > max) max = range[i]!;
    const ids: number[] = [];
    const weights: number[] = [];
    for (let i = 0; i < COMBO_COUNT; i++) {
      if (range[i]! <= max * 0.01) continue;
      if (known.includes(COMBO_A[i]!) || known.includes(COMBO_B[i]!)) continue;
      ids.push(i);
      weights.push(range[i]!);
    }
    if (ids.length === 0)
      return { mean: 0.5, boards: () => new Float32Array(this.count || 1).fill(0.5) };

    const id = Int32Array.from(ids);
    const weight = Float32Array.from(weights);
    let cached: Float32Array | null = null;
    let exact = 0;
    const perBoard = () => {
      if (cached) return cached;
      const table = this.outcomes();
      cached = new Float32Array(this.count);
      let allWon = 0;
      let allLive = 0;
      for (let r = 0; r < this.count; r++) {
        const base = r * COMBO_COUNT;
        let won = 0;
        let live = 0;
        for (let k = 0; k < id.length; k++) {
          const o = table[base + id[k]!]!;
          if (o === DEAD) continue;
          won += o * weight[k]!;
          live += weight[k]!;
        }
        cached[r] = live > 0 ? won / (2 * live) : 0.5;
        allWon += won;
        allLive += live;
      }
      exact = allLive > 0 ? allWon / (2 * allLive) : 0.5;
      return cached;
    };

    if (this.board.length === 0) {
      let won = 0;
      let live = 0;
      for (let k = 0; k < id.length; k++) {
        won += weight[k]! * CLASS_EQUITY[this.cls * CLASS_COUNT + COMBO_CLASS[id[k]!]!]!;
        live += weight[k]!;
      }
      return { mean: won / live, boards: perBoard };
    }
    perBoard();
    return { mean: exact, boards: perBoard };
  }

  /** Chance of beating all of these ranges at once. */
  beatAll(fields: readonly Field[]): number {
    if (fields.length === 0) return 1;
    if (fields.length === 1) return fields[0]!.mean;
    const boards = fields.map((f) => f.boards());
    let sum = 0;
    const means = new Float64Array(fields.length);
    for (let r = 0; r < this.count; r++) {
      let p = 1;
      for (let i = 0; i < boards.length; i++) {
        p *= boards[i]![r]!;
        means[i]! += boards[i]![r]!;
      }
      sum += p;
    }
    let share = sum / this.count;
    // Preflop boards are sampled: correct each opponent back to the exact table.
    fields.forEach((f, i) => (share *= means[i]! > 0 ? f.mean / (means[i]! / this.count) : 1));
    return Math.min(1, share);
  }
}

let lastShowdown: { key: string; value: Showdown } | null = null;
function showdownFor(hero: readonly [Card, Card], board: readonly Card[]): Showdown {
  const key = `${hero.join()}|${board.join()}`;
  if (lastShowdown?.key !== key) lastShowdown = { key, value: new Showdown(hero, board) };
  return lastShowdown.value;
}

// ── Future streets ──────────────────────────────────────────────────

/**
 * What later streets add to a hand's raw showdown share, as a fraction of the
 * pot. Strong hands go on to win extra bets (so this can exceed 1); weak hands
 * get pushed off some of their equity.
 *
 * Flop and turn are fitted to simulated play, then roughly halved, because
 * nobody plays the later streets as well as the simulation. Preflop is set so
 * that defending ranges land near commonly published ones: against these
 * opponents wider play would profit too, but it would teach bad habits.
 */
export const REALIZE: Record<Street, { base: number; position: number; curve: number }> = {
  preflop: { base: -0.035, position: 0.035, curve: 0.6 },
  flop: { base: 0.13, position: 0.01, curve: 0.65 },
  turn: { base: 0.05, position: 0.005, curve: 0.25 },
  river: { base: 0, position: 0, curve: 0 },
};

function realize(
  share: number,
  spot: { street: Street; inPosition: boolean; rivals: number; depth: number; playability: number },
): number {
  if (spot.street === 'river' || spot.depth <= 0) return share;
  const { base, position, curve } = REALIZE[spot.street];
  const room = Math.min(1, spot.depth / 2.5);
  const edge = share - 1 / (spot.rivals + 1);
  const shift = base + (spot.inPosition ? position : -position) + curve * edge;
  // Sets, straights, and flushes need deep stacks to pay for the times they miss.
  const deep = Math.min(1, spot.depth / 12);
  return Math.max(0, share + room * shift + 1.2 * deep * spot.playability);
}

// ── Expected value of one action ────────────────────────────────────

interface Rival {
  id: number;
  folds: number;
  raises: number;
  /** Chips in this hand if they continue without raising. */
  total: number;
  stackAfter: number;
  calling: Field;
  raising: Field | null;
  raiseTo: number;
}

function evaluate(
  hand: Hand,
  heroId: number,
  ranges: Ranges,
  action: Action,
  showdown: Showdown,
): Omit<Option, 'type' | 'to'> {
  const after = commit(hand, heroId, action);
  const hero = after.seats[heroId]!;
  const paid = hero.total - hand.seats[heroId]!.total;
  const playability =
    hand.street === 'preflop' ? PLAYABILITY[classOf(hero.cards![0], hero.cards![1])]! : 0;

  const rivals: Rival[] = opponentsOf(after, heroId).map((v) => {
    const range = removeCards(ranges[v.id]!, [...hero.cards!, ...hand.board]);
    if (!owesAction(after, v)) {
      return {
        id: v.id,
        folds: 0,
        raises: 0,
        total: v.total,
        stackAfter: v.stack,
        calling: showdown.field(range),
        raising: null,
        raiseTo: 0,
      };
    }
    const policy = policyFor(after, v.id, ranges[v.id]!);
    const calls = new Float32Array(COMBO_COUNT);
    const raise = new Float32Array(COMBO_COUNT);
    let all = 0;
    let called = 0;
    let raised = 0;
    for (let i = 0; i < COMBO_COUNT; i++) {
      const w = range[i]!;
      if (w === 0) continue;
      all += w;
      called += calls[i] = w * policy.passive[i]!;
      raised += raise[i] = w * policy.aggressive[i]!;
    }
    const owed = Math.min(v.stack, after.bet - v.street);
    return {
      id: v.id,
      folds: all > 0 ? Math.max(0, 1 - (called + raised) / all) : 1,
      raises: all > 0 ? raised / all : 0,
      total: v.total + owed,
      stackAfter: v.stack - owed,
      calling: showdown.field(calls),
      raising: raised > 0.004 * all ? showdown.field(raise) : null,
      raiseTo: policy.sizes[0]?.to ?? 0,
    };
  });

  /** Chips won, net of what this action cost, if exactly `field` continues. */
  const settle = (
    field: { id: number; total: number; stackAfter: number; field: Field }[],
    heroTotal: number,
    heroStack: number,
  ): { net: number; share: number } => {
    const cost = heroTotal - hand.seats[heroId]!.total;
    const totals = new Map(after.seats.map((s) => [s.id, s.total]));
    for (const f of field) totals.set(f.id, f.total);
    const others = [...totals].filter(([id]) => id !== heroId).map(([, t]) => t);
    const atRisk = Math.min(heroTotal, Math.max(...others));
    const refund = heroTotal - atRisk;
    if (field.length === 0)
      return {
        net: others.reduce((a, t) => a + Math.min(t, atRisk), 0) + atRisk + refund - cost,
        share: 1,
      };

    const pot = others.reduce((a, t) => a + Math.min(t, atRisk), 0) + atRisk;
    const depth = Math.min(heroStack, Math.max(...field.map((f) => f.stackAfter))) / pot;
    const inPosition = hasPosition(after, heroId, field.map((f) => after.seats[f.id]!)); // prettier-ignore
    const levels = [...new Set(field.map((f) => Math.min(f.total, atRisk)))].sort((a, b) => a - b);
    let won = 0;
    let floor = 0;
    let mainShare = 0;
    for (const level of levels) {
      const slice = [...others, atRisk].reduce(
        (a, t) => a + Math.max(0, Math.min(t, level) - floor),
        0,
      );
      const eligible = field.filter((f) => f.total >= level);
      const share = showdown.beatAll(eligible.map((f) => f.field));
      if (floor === 0) mainShare = share;
      won +=
        slice *
        realize(share, {
          street: hand.street,
          inPosition,
          rivals: eligible.length,
          depth,
          playability,
        });
      floor = level;
    }
    return { net: won + refund - cost, share: mainShare };
  };

  // Case 1: nobody raises. Walk every combination of who calls.
  const noRaise = rivals.reduce((p, v) => p * (1 - v.raises), 1);
  const everyoneFolds = rivals.reduce((p, v) => p * v.folds, 1);
  let ev = 0;
  let calledShare = 0;
  let calledWeight = 0;
  for (let mask = 0; mask < 1 << rivals.length; mask++) {
    let p = 1;
    const field: { id: number; total: number; stackAfter: number; field: Field }[] = [];
    rivals.forEach((v, i) => {
      const quiet = 1 - v.raises;
      const foldP = quiet > 0 ? v.folds / quiet : 0;
      if (mask & (1 << i)) {
        p *= 1 - foldP;
        field.push({ id: v.id, total: v.total, stackAfter: v.stackAfter, field: v.calling });
      } else p *= foldP;
    });
    if (p < 1e-4) continue;
    const { net, share } = settle(field, hero.total, hero.stack);
    ev += noRaise * p * net;
    if (field.length > 0) {
      calledShare += p * share;
      calledWeight += p;
    }
  }

  // Case 2: someone raises. Hero takes the better of folding and calling.
  const raiseMass = rivals.reduce((s, v) => s + v.raises, 0);
  if (raiseMass > 0) {
    let raisedEv = 0;
    for (const v of rivals) {
      if (v.raises === 0) continue;
      let best = -paid;
      if (v.raising) {
        const seat = after.seats[v.id]!;
        const call = Math.min(hero.stack, Math.max(0, v.raiseTo - hero.street));
        const theirs = seat.total + v.raiseTo - seat.street;
        const field = [
          {
            id: v.id,
            total: theirs,
            stackAfter: seat.stack - (v.raiseTo - seat.street),
            field: v.raising,
          },
        ];
        best = Math.max(best, settle(field, hero.total + call, hero.stack - call).net);
      }
      raisedEv += (v.raises / raiseMass) * best;
    }
    ev += (1 - noRaise) * raisedEv;
  }

  return {
    ev: ev / hand.bb,
    folds: everyoneFolds,
    called: calledWeight > 0 ? calledShare / calledWeight : 0,
  };
}

// ── The full picture ────────────────────────────────────────────────

/** The options worth comparing in this spot. */
export function candidates(hand: Hand, heroId: number): Action[] {
  const rules = legal(hand, heroId);
  const out: Action[] = rules.canCheck ? [{ type: 'check' }] : [{ type: 'fold' }, { type: 'call' }];
  if (!rules.canRaise) return out;
  const type: ActionType = rules.opening ? 'bet' : 'raise';
  const sizes = new Set<number>();
  if (hand.street === 'preflop') {
    sizes.add(preflopRaiseTo(hand, heroId));
  } else if (rules.opening) {
    for (const share of [0.33, 0.67, 1]) sizes.add(betTo(hand, heroId, share));
    if (rules.maxTo <= potSize(hand) * 1.6) sizes.add(rules.maxTo);
  } else {
    const to = postflopRaiseTo(hand, heroId);
    sizes.add(to);
    if (rules.maxTo <= to * 2.5) sizes.add(rules.maxTo);
  }
  return [...out, ...[...sizes].sort((a, b) => a - b).map((to) => ({ type, to }))];
}

export function spotKind(hand: Hand, heroId: number): SpotKind {
  if (hand.street === 'preflop') {
    const { raises, limpers } = preflopStory(hand);
    if (raises === 0) {
      if (legal(hand, heroId).canCheck) return 'bb-option';
      return limpers > 0 ? 'vs-limp' : 'open';
    }
    return raises === 1 ? 'vs-open' : raises === 2 ? 'vs-3bet' : 'vs-4bet';
  }
  if (hand.bet > 0) {
    return hand.log.some((e) => e.street === hand.street && e.type === 'raise')
      ? 'vs-raise'
      : 'vs-bet';
  }
  if (hasInitiative(hand, heroId)) return hand.street === 'flop' ? 'cbet' : 'barrel';
  const checked = hand.log.some((e) => e.street === hand.street && e.type === 'check');
  return checked ? 'checked-to' : 'lead';
}

/**
 * First-in decisions follow the opening charts: the chart decides the sign,
 * and distance from its edge decides how much a deviation costs.
 */
function applyOpenChart(
  options: Option[],
  inside: boolean,
  width: number,
  rank: number,
  smallBlind: boolean,
  /** Blinds to win, and the most that can be bet, both in big blinds. */
  { blinds, effective, standard }: { blinds: number; effective: number; standard: number },
): void {
  const raise = options.find((o) => o.type === 'raise' && o.to === standard);
  if (!raise) return;
  const beyond = Math.max(0, rank - width);
  const depth = Math.max(0, width - rank);
  raise.ev = inside
    ? Math.max(raise.ev, 0.06 + 1.2 * depth)
    : Math.min(raise.ev, -0.08 - 1.2 * beyond);
  for (const o of options) {
    if (o.type === 'raise' && o !== raise) {
      o.ev = Math.min(o.ev, raise.ev);
      // Oversized opens chase away the hands you want in, so with deep stacks a
      // strong hand ends up winning little more than the blinds.
      const oversize = effective > 15 ? Math.min(1, Math.max(0, o.to / standard - 2) / 6) : 0;
      o.ev = Math.min(o.ev, raise.ev + oversize * (Math.min(raise.ev, blinds) - raise.ev));
      // Anything from a minimum raise to 3 big blinds is a normal open, and 4 is close.
      if (inside && o.to <= 2 * standard)
        o.ev = Math.max(o.ev, raise.ev - (o.to <= 1.25 * standard ? 0.06 : 0.15));
    }
    if (o.type !== 'call') continue;
    if (inside)
      o.ev = Math.min(o.ev, raise.ev - Math.max(smallBlind ? 0.08 : 0.15, 0.35 * raise.ev));
    else o.ev = Math.min(o.ev, smallBlind ? -0.03 - 0.4 * beyond : -0.15 - 0.8 * beyond);
  }
}

export interface AnalyzeInput {
  hand: Hand;
  hero: number;
  ranges: Ranges;
  /** Grade this exact action too, whatever its size. */
  chosen?: Action;
}

export function analyze({ hand, hero: heroId, ranges, chosen }: AnalyzeInput): Analysis {
  const seat = hand.seats[heroId]!;
  const cards = seat.cards!;
  const rules = legal(hand, heroId);
  const pot = potSize(hand);
  const showdown = showdownFor(cards, hand.board);
  const kind = spotKind(hand, heroId);
  const cls = classOf(cards[0], cards[1]);

  const actions = candidates(hand, heroId);
  if (
    chosen &&
    (chosen.type === 'bet' || chosen.type === 'raise') &&
    !actions.some((a) => a.to === chosen.to)
  ) {
    actions.push(chosen);
  }
  const options: Option[] = actions.map((a) =>
    a.type === 'fold'
      ? { type: 'fold', to: 0, ev: 0, folds: 0, called: 0 }
      : {
          type: a.type,
          to: a.type === 'check' ? 0 : a.type === 'call' ? seat.street + rules.toCall : a.to!,
          ...evaluate(hand, heroId, ranges, a, showdown),
        },
  );

  let chart: Analysis['chart'] = null;
  if (kind === 'open') {
    const dealt = hand.seats.filter((s) => s.status !== 'out').length;
    const { hands, width } = openChart(seat.position, dealt);
    chart = { inside: hands.has(cls), width, headsUp: dealt === 2 };
    applyOpenChart(
      options,
      chart.inside,
      width,
      HAND_RANK[cls]!,
      seat.position === 'SB' || dealt === 2,
      {
        blinds: pot / hand.bb,
        effective:
          Math.min(
            seat.stack + seat.street,
            Math.max(...opponentsOf(hand, heroId).map((v) => v.stack + v.street)),
          ) / hand.bb,
        standard: preflopRaiseTo(hand, heroId),
      },
    );
  }
  options.sort((a, b) => ORDER[a.type] - ORDER[b.type] || a.to - b.to);
  let best = 0;
  options.forEach((o, i) => (best = o.ev > options[best]!.ev ? i : best));

  const live = opponentsOf(hand, heroId);
  const known = [...cards, ...hand.board];
  const clean = live.map((v) => removeCards(ranges[v.id]!, known));
  const holdings = ((52 - known.length) * (51 - known.length)) / 2;
  const villains = live.map(
    (v, i): VillainRead => ({
      seat: v.id,
      name: v.name,
      style: styleOf(v).id,
      position: v.position,
      width: rangeWeight(clean[i]!) / holdings,
      grid: gridOf(clean[i]!),
      mix: hand.board.length >= 3 ? rangeMix(clean[i]!, hand.board) : null,
    }),
  );
  const aggressor = [...hand.log]
    .reverse()
    .find(
      (e) =>
        e.seat !== heroId &&
        (e.type === 'bet' || e.type === 'raise') &&
        isLive(hand.seats[e.seat]!),
    );
  const focus = Math.max(
    0,
    live.findIndex((v) => v.id === aggressor?.seat),
  );

  // Players who have not acted yet preflop are not in the pot in any real sense.
  const contesting = live
    .map((v, i) => ({ v, range: clean[i]! }))
    .filter(({ v }) => hand.street !== 'preflop' || v.last !== null || v.status === 'allin');
  const field = contesting.length > 0 ? contesting.map((c) => c.range) : [clean[focus]!];

  return {
    kind,
    street: hand.street,
    position: seat.position,
    hero: [cards[0], cards[1]],
    board: [...hand.board],
    options,
    best,
    equity: showdown.beatAll(field.map((r) => showdown.field(r))),
    need:
      rules.toCall > 0
        ? rules.toCall / (contestable(hand, heroId, rules.toCall) + rules.toCall)
        : 0,
    pot,
    toCall: rules.toCall,
    bb: hand.bb,
    inPosition: hasPosition(hand, heroId),
    chart,
    villains,
    focus,
  };
}

const ORDER: Record<ActionType, number> = { fold: 0, check: 1, call: 2, bet: 3, raise: 4 };

/** The part of the pot the hero can actually win after calling. */
function contestable(hand: Hand, heroId: number, toCall: number): number {
  const mine = hand.seats[heroId]!.total + toCall;
  return hand.seats.reduce(
    (sum, s) => sum + (s.id === heroId ? s.total : Math.min(s.total, mine)),
    0,
  );
}

function gridOf(range: Range): string {
  const sums = new Float32Array(CLASS_COUNT);
  for (let i = 0; i < COMBO_COUNT; i++) sums[COMBO_CLASS[i]!]! += range[i]!;
  let out = '';
  for (let c = 0; c < CLASS_COUNT; c++)
    out += Math.min(9, Math.round((9 * sums[c]!) / CLASS_COMBOS[c]!));
  return out;
}

// ── Grading ─────────────────────────────────────────────────────────

export type Verdict = 'best' | 'good' | 'inaccurate' | 'mistake' | 'blunder';
export const VERDICTS: readonly Verdict[] = ['best', 'good', 'inaccurate', 'mistake', 'blunder'];

export interface Grade {
  verdict: Verdict;
  /** Index of the chosen option. */
  chosen: number;
  /** Big blinds given up against the best option. */
  loss: number;
}

export function indexOfAction(analysis: Analysis, action: Action): number {
  const sized = action.type === 'bet' || action.type === 'raise';
  return analysis.options.findIndex(
    (o) => o.type === action.type && (!sized || o.to === action.to),
  );
}

/** Judge by EV lost relative to the pot, with a floor for big absolute losses. */
export function verdictFor(loss: number, potBB: number): Verdict {
  const share = loss / Math.max(potBB, 1);
  if (loss <= 0.05 || share <= 0.015) return loss >= 4 ? 'mistake' : 'best';
  if (loss >= 10 || (share > 0.3 && loss > 0.4)) return 'blunder';
  if (loss >= 4 || share > 0.13) return 'mistake';
  return share > 0.05 ? 'inaccurate' : 'good';
}

export function grade(analysis: Analysis, action: Action): Grade {
  const chosen = indexOfAction(analysis, action);
  if (chosen < 0) throw new Error(`No analysis for ${action.type} ${action.to ?? ''}`);
  const loss = Math.max(0, analysis.options[analysis.best]!.ev - analysis.options[chosen]!.ev);
  return { verdict: verdictFor(loss, analysis.pot / analysis.bb), chosen, loss };
}
