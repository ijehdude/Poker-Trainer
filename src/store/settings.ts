'use client';

import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import type { StyleId } from '@/engine/policy';
import { KEYS, persisted } from '@/lib/storage';

export type Motion = 'system' | 'on' | 'off';

export interface Settings {
  coachMode: 'offline' | 'cloud';
  soundEnabled: boolean;
  motion: Motion;
  /** Opponents clockwise from the hero. */
  tableStyles: StyleId[];
  startingStackBB: number;
  /** Show your chance of winning and the price before you act. */
  liveNumbers: boolean;
  fourColorDeck: boolean;
  update: (patch: Partial<Omit<Settings, 'update'>>) => void;
}

export const OPPONENTS = 4;

/** Carry preferences over from earlier versions of the app. */
export function migrateSettings(old: unknown): Partial<Settings> {
  const s = { ...(old as Record<string, unknown>) };
  const out: Partial<Settings> = {};
  if (s.coachMode === 'cloud' || s.coachMode === 'offline') out.coachMode = s.coachMode;
  if (typeof s.soundEnabled === 'boolean') out.soundEnabled = s.soundEnabled;
  if (s.motion === 'on' || s.motion === 'off') out.motion = s.motion;
  if (typeof s.startingStackBB === 'number') out.startingStackBB = s.startingStackBB;
  if (typeof s.showEquityOverlay === 'boolean') out.liveNumbers = s.showEquityOverlay;
  if (Array.isArray(s.tableStyles) && s.tableStyles.length >= OPPONENTS) {
    out.tableStyles = s.tableStyles.slice(0, OPPONENTS) as StyleId[];
  }
  return out;
}

export const useSettings = create<Settings>()(
  persist(
    (set) => ({
      coachMode: 'offline',
      soundEnabled: false,
      motion: 'system',
      tableStyles: ['nit', 'tag', 'lag', 'station'],
      startingStackBB: 100,
      liveNumbers: true,
      fourColorDeck: true,
      update: (patch) => set(patch),
    }),
    {
      name: KEYS.settings,
      storage: persisted,
      version: 3,
      migrate: (old) => migrateSettings(old) as Settings,
      skipHydration: true,
    },
  ),
);
