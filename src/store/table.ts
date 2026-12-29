'use client';

/** The table between hands: who sits where, with how many chips. */

import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import type { Hand, PlayerConfig } from '@/engine/hand';
import type { StyleId } from '@/engine/policy';
import { KEYS, persisted } from '@/lib/storage';

export type TableStatus = 'none' | 'playing' | 'busted' | 'won';

export interface TableState {
  players: PlayerConfig[];
  button: number;
  handsPlayed: number;
  status: TableStatus;
  open: (styles: readonly StyleId[], stack: number) => void;
  rebuy: (stack: number) => void;
  record: (hand: Hand) => void;
}

const NAMES: Record<StyleId, readonly string[]> = {
  nit: ['Vault', 'Rocky', 'Stone', 'Granite'],
  tag: ['Sterling', 'Mason', 'Ace', 'Quinn'],
  lag: ['Riot', 'Blaze', 'Maverick', 'Jett'],
  station: ['Penny', 'Dax', 'Sticky', 'Moss'],
  balanced: ['Nova', 'Sage', 'Pixel', 'Wren'],
};

type Saved = Pick<TableState, 'players' | 'button' | 'handsPlayed' | 'status'>;
const EMPTY: Saved = { players: [], button: 0, handsPlayed: 0, status: 'none' };

/** Keep a game in progress from the previous version, in whole chips. */
export function migrateTable(old: unknown): Saved {
  const s = old as {
    active?: boolean;
    status?: string;
    buttonSeat?: number;
    handsCompleted?: number;
    players?: {
      name: string;
      style: string | null;
      isHero: boolean;
      stack: number;
      eliminated?: boolean;
    }[];
  };
  if (!s?.active || s.status !== 'active' || s.players?.length !== 5 || !s.players[0]?.isHero)
    return EMPTY;
  const players = s.players.map((p) => ({
    name: p.name,
    style: p.style,
    isHero: p.isHero,
    stack: p.eliminated ? 0 : Math.max(0, Math.round(p.stack)),
  }));
  if (players[0]!.stack === 0 || players.filter((p) => p.stack > 0).length < 2) return EMPTY;
  return {
    players,
    button: s.buttonSeat ?? 0,
    handsPlayed: s.handsCompleted ?? 0,
    status: 'playing',
  };
}

const nextButton = (players: readonly PlayerConfig[], from: number): number => {
  for (let i = 1; i <= players.length; i++) {
    const seat = (from + i) % players.length;
    if (players[seat]!.stack > 0) return seat;
  }
  return from;
};

export const useTable = create<TableState>()(
  persist(
    (set, get) => ({
      ...EMPTY,
      open: (styles, stack) => {
        const used = new Map<StyleId, number>();
        const villains = styles.map((style): PlayerConfig => {
          const n = used.get(style) ?? 0;
          used.set(style, n + 1);
          return { name: NAMES[style][n % 4]!, isHero: false, style, stack };
        });
        set({
          players: [{ name: 'You', isHero: true, style: null, stack }, ...villains],
          button: Math.floor(Math.random() * (styles.length + 1)),
          handsPlayed: 0,
          status: 'playing',
        });
      },
      rebuy: (stack) =>
        set({
          players: get().players.map((p) => (p.isHero ? { ...p, stack } : p)),
          status: 'playing',
        }),
      record: (hand) => {
        const players = get().players.map((p, i) => ({ ...p, stack: hand.seats[i]!.stack }));
        const heroOut = players.some((p) => p.isHero && p.stack === 0);
        const alive = players.filter((p) => p.stack > 0).length;
        set({
          players,
          button: nextButton(players, hand.button),
          handsPlayed: get().handsPlayed + 1,
          status: heroOut ? 'busted' : alive === 1 ? 'won' : 'playing',
        });
      },
    }),
    {
      name: KEYS.table,
      storage: persisted,
      version: 3,
      migrate: (old) => migrateTable(old) as TableState,
      partialize: ({ players, button, handsPlayed, status }) =>
        ({ players, button, handsPlayed, status }) as TableState,
      skipHydration: true,
    },
  ),
);
