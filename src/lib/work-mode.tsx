'use client';

import { createContext, useContext, useSyncExternalStore } from 'react';

export type WorkMode = 'worker' | 'advertiser';

type WorkModeContextValue = {
  mode: WorkMode;
  setMode: (mode: WorkMode) => void;
};

const STORAGE_KEY = 'al-workers-work-mode';
const CHANGE_EVENT = 'al-workers-work-mode-change';

const WorkModeContext = createContext<WorkModeContextValue>({
  mode: 'worker',
  setMode: () => {}
});

function getStoredMode(): WorkMode {
  try {
    return window.localStorage.getItem(STORAGE_KEY) === 'advertiser'
      ? 'advertiser'
      : 'worker';
  } catch {
    return 'worker';
  }
}

function subscribeToWorkMode(onChange: () => void) {
  window.addEventListener(CHANGE_EVENT, onChange);
  window.addEventListener('storage', onChange);

  return () => {
    window.removeEventListener(CHANGE_EVENT, onChange);
    window.removeEventListener('storage', onChange);
  };
}

export function WorkModeProvider({ children }: { children: React.ReactNode }) {
  const mode = useSyncExternalStore(
    subscribeToWorkMode,
    getStoredMode,
    (): WorkMode => 'worker'
  );

  function setMode(nextMode: WorkMode) {
    try {
      window.localStorage.setItem(STORAGE_KEY, nextMode);
    } catch (error) {
      console.warn('[work-mode] could not save preference:', error);
    }
    window.dispatchEvent(new Event(CHANGE_EVENT));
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
