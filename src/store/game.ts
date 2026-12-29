'use client';

/** The hand being played right now. Rules and strategy live in the engine. */

import { create } from 'zustand';
import { type Analysis, grade, indexOfAction, publicView } from '@/engine/analyze';
import { shuffledDeck } from '@/engine/cards';
import { comboIndex } from '@/engine/combos';
import { act, type Action, dealHand, type Hand } from '@/engine/hand';
import {
  chooseAction,
  policyFor,
  type Ranges,
  startingRanges,
  updateRanges,
} from '@/engine/policy';
import { engine } from '@/lib/engine';
import { compact, type Decision, saveHand } from '@/lib/history';
import { useTable } from './table';

const HERO = 0;

interface GameState {
  hand: Hand | null;
  ranges: Ranges;
  deck: number[];
  actions: Action[];
  /** The coach's view of the decision in front of the hero, once ready. */
  analysis: Analysis | null;
  /** Graded decisions this hand, oldest first. */
  decisions: Decision[];
  /** Whether the hero asked for the answer before acting. */
  revealed: boolean;
  deal: () => void;
  heroAct: (action: Action) => void;
  opponentAct: () => void;
  /** Play the rest of the hand at once, after folding. */
  finish: () => void;
  reveal: () => void;
  clear: () => void;
}

/** One hand's grades. Kept outside the store so a quick next deal cannot lose them. */
interface Scorecard {
  decisions: Decision[];
  pending: Promise<void>[];
}
let scorecard: Scorecard = { decisions: [], pending: [] };

export const useGame = create<GameState>()((set, get) => {
  const isHeroTurn = (hand: Hand) => !hand.done && hand.toAct === HERO;

  /** Move to the next state and start whatever work it calls for. */
  const advance = (action: Action, policy?: ReturnType<typeof policyFor>) => {
    const { hand, ranges, actions } = get();
    if (!hand) return;
    const next = act(hand, action);
    set({
      hand: next,
      ranges: updateRanges(hand, next, ranges, action, policy),
      actions: [...actions, action],
      analysis: null,
      revealed: false,
    });
    if (next.done) void wrapUp(next);
    else if (isHeroTurn(next)) think(next);
  };

  const think = (hand: Hand) => {
    void engine
      .analyze({ hand: publicView(hand, HERO), hero: HERO, ranges: get().ranges })
      .then((analysis) => {
        if (get().hand === hand) set({ analysis });
      })
      .catch(() => undefined);
  };

  const wrapUp = async (hand: Hand) => {
    const { deck, actions } = get();
    const card = scorecard;
    useTable.getState().record(hand);
    await Promise.allSettled(card.pending);
    const seat = hand.seats[HERO]!;
    saveHand({
      id: `${Date.now().toString(36)}-${hand.number}`,
      at: Date.now(),
      number: hand.number,
      sb: hand.sb,
      bb: hand.bb,
      button: hand.button,
      players: hand.seats.map((s) => ({
        name: s.name,
        isHero: s.isHero,
        style: s.style,
        stack: s.startStack,
      })),
      deck,
      actions,
      decisions: card.decisions,
      net: (seat.stack - seat.startStack) / hand.bb,
    });
  };

  return {
    hand: null,
    ranges: {},
    deck: [],
    actions: [],
    analysis: null,
    decisions: [],
    revealed: false,

    deal: () => {
      const { players, button, handsPlayed, status } = useTable.getState();
      if (status !== 'playing') return;
      scorecard = { decisions: [], pending: [] };
      const deck = shuffledDeck(Math.random);
      const hand = dealHand({ players, button, sb: 1, bb: 2, number: handsPlayed + 1, deck });
      set({
        hand,
        deck,
        ranges: startingRanges(hand),
        actions: [],
        decisions: [],
        analysis: null,
        revealed: false,
      });
      if (hand.done) void wrapUp(hand);
      else if (isHeroTurn(hand)) think(hand);
    },

    heroAct: (action) => {
      const { hand, ranges, analysis, actions } = get();
      if (!hand || !isHeroTurn(hand)) return;
      const ready = analysis && indexOfAction(analysis, action) >= 0;
      const spot = { hand: publicView(hand, HERO), hero: HERO, ranges, chosen: action };
      const step = actions.length;
      const card = scorecard;
      const job = (ready ? Promise.resolve(analysis) : engine.analyze(spot)).then((a) => {
        const result = grade(a, action);
        const decision: Decision = {
          step,
          street: a.street,
          position: a.position,
          kind: a.kind,
          action,
          verdict: result.verdict,
          loss: Math.round(result.loss * 1000) / 1000,
          analysis: compact(a),
          grade: result,
        };
        card.decisions = [...card.decisions, decision].sort((x, y) => x.step - y.step);
        if (scorecard === card) set({ decisions: card.decisions });
      });
      card.pending.push(job);
      advance(action);
    },

    opponentAct: () => {
      const { hand, ranges } = get();
      if (!hand || hand.done || hand.toAct === HERO) return;
      const seat = hand.seats[hand.toAct]!;
      const policy = policyFor(hand, seat.id, ranges[seat.id]!);
      advance(
        chooseAction(
          hand,
          seat.id,
          comboIndex(seat.cards![0], seat.cards![1]),
          policy,
          Math.random,
        ),
        policy,
      );
    },

    finish: () => {
      for (let guard = 0; guard < 200; guard++) {
        const { hand } = get();
        if (!hand || hand.done || hand.toAct === HERO) return;
        get().opponentAct();
      }
    },

    reveal: () => set({ revealed: true }),
    clear: () => {
      scorecard = { decisions: [], pending: [] };
      set({
        hand: null,
        ranges: {},
        deck: [],
        actions: [],
        decisions: [],
        analysis: null,
        revealed: false,
      });
    },
  };
});
