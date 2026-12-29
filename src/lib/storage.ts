/** Everything the app remembers lives in this browser, under one prefix. */

import { createJSONStorage } from 'zustand/middleware';

const PREFIX = 'pt:';

function local(): Storage | null {
  try {
    return typeof window === 'undefined' ? null : window.localStorage;
  } catch {
    return null; // blocked by privacy settings
  }
}

export function read<T>(key: string, fallback: T): T {
  try {
    const raw = local()?.getItem(PREFIX + key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

/** Returns false when the browser refused, usually because storage is full. */
export function write(key: string, value: unknown): boolean {
  try {
    local()?.setItem(PREFIX + key, JSON.stringify(value));
    return true;
  } catch {
    return false;
  }
}

export const remove = (key: string): void => local()?.removeItem(PREFIX + key);

/** For zustand's persist middleware. */
export const persisted = createJSONStorage(() => ({
  getItem: (name) => local()?.getItem(PREFIX + name) ?? null,
  setItem: (name, value) => {
    try {
      local()?.setItem(PREFIX + name, value);
    } catch {
      // Full or blocked: keep playing, just without saving.
    }
  },
  removeItem: (name) => local()?.removeItem(PREFIX + name),
}));

export const KEYS = {
  settings: 'settings',
  table: 'session',
  drills: 'drill-progress',
  /** v1 hands under "hand-history" carry the old, wrong verdicts and stay unread. */
  hands: 'hands-v2',
} as const;
