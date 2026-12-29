'use client';

import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import type { DrillCategory } from '@/engine/drills';
import { KEYS, persisted } from '@/lib/storage';

export interface Progress {
  attempts: number;
  correct: number;
  /** Last 20 answers, newest last. */
  recent: boolean[];
}

interface DrillState {
  progress: Partial<Record<DrillCategory, Progress>>;
  record: (category: DrillCategory, correct: boolean) => void;
}

/** Same shape as the previous version, so existing progress carries over. */
export const useDrills = create<DrillState>()(
  persist(
    (set) => ({
      progress: {},
      record: (category, correct) =>
        set(({ progress }) => {
          const p = progress[category] ?? { attempts: 0, correct: 0, recent: [] };
          return {
            progress: {
              ...progress,
              [category]: {
                attempts: p.attempts + 1,
                correct: p.correct + (correct ? 1 : 0),
                recent: [...p.recent, correct].slice(-20),
              },
            },
          };
        }),
    }),
    { name: KEYS.drills, storage: persisted, version: 1, skipHydration: true },
  ),
);
