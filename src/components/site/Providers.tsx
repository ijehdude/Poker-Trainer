'use client';

import { createContext, type ReactNode, useContext, useEffect, useState } from 'react';
import { useDrills } from '@/store/drills';
import { useSettings } from '@/store/settings';
import { useTable } from '@/store/table';

const Ready = createContext(false);
/** True once saved data has been read; false while rendering on the server. */
export const useReady = (): boolean => useContext(Ready);

export function Providers({ children }: { children: ReactNode }) {
  const [ready, setReady] = useState(false);
  const motion = useSettings((s) => s.motion);

  useEffect(() => {
    void Promise.all([useSettings, useTable, useDrills].map((s) => s.persist.rehydrate())).then(
      () => setReady(true),
    );
  }, []);
  useEffect(() => {
    document.documentElement.dataset.motion = motion;
  }, [motion]);

  return <Ready.Provider value={ready}>{children}</Ready.Provider>;
}
