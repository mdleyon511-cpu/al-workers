'use client';

import { createContext, useContext, useEffect, useState } from 'react';

export type WorkMode = 'worker' | 'advertiser';

type WorkModeContextValue = {
  mode: WorkMode;
  setMode: (mode: WorkMode) => void;
};

const STORAGE_KEY = 'al-workers-work-mode';

const WorkModeContext = createContext<WorkModeContextValue>({
  mode: 'worker',
  setMode: () => {}
});

export function WorkModeProvider({ children }: { children: React.ReactNode }) {
  const [mode, setModeState] = useState<WorkMode>('worker');

  useEffect(() => {
    try {
      const savedMode = window.localStorage.getItem(STORAGE_KEY);
      if (savedMode === 'worker' || savedMode === 'advertiser') {
        setModeState(savedMode);
      }
    } catch (error) {
      console.warn('[work-mode] saved preference unavailable:', error);
    }
  }, []);

  function setMode(nextMode: WorkMode) {
    setModeState(nextMode);
    try {
      window.localStorage.setItem(STORAGE_KEY, nextMode);
    } catch (error) {
      console.warn('[work-mode] could not save preference:', error);
    }
  }

  return (
    <WorkModeContext.Provider value={{ mode, setMode }}>
      {children}
    </WorkModeContext.Provider>
  );
}

export function useWorkMode() {
  return useContext(WorkModeContext);
}
