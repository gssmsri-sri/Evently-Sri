import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import type { AppState, Task } from '../types';
import { seed } from '../data/seed';
import { toLocal } from './rules';

const KEY = 'event-workspace-r0';

interface Toast {
  text: string;
  undo?: () => void;
}

interface Store {
  state: AppState;
  /** Applies a change to a copy of the state and returns whatever the change returns. */
  update: <T>(change: (draft: AppState) => T) => T;
  reset: () => void;
  toast: (text: string, undo?: () => void) => void;
  toastMessage?: Toast;
  dismissToast: () => void;
}

const Context = createContext<Store | null>(null);

/** Version 1 tasks had one owner. Version 2 allows several assignees. */
function upgradeV1(saved: AppState): AppState {
  const tasks = (saved.tasks as (Omit<Task, 'assignees'> & { ownerId?: string; accepted?: boolean })[]).map(
    ({ ownerId, accepted, ...t }) => ({ ...t, assignees: ownerId ? [{ userId: ownerId, accepted: !!accepted }] : [] }),
  );
  // data saved before the Files screen existed has no file list
  return { ...saved, version: 2, tasks, files: saved.files ?? seed().files };
}

function load(): AppState {
  try {
    const saved = JSON.parse(localStorage.getItem(KEY) ?? 'null') as AppState | null;
    if (saved?.version === 1 || saved?.version === 2) {
      const upgraded = saved.version === 1 ? upgradeV1(saved) : saved;
      return { ...upgraded, now: saved.demoDate ?? toLocal(new Date()) };
    }
  } catch {
    // unreadable or blocked storage: start from the demo data
  }
  return seed();
}

export function StoreProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState(load);
  const [toastMessage, setToast] = useState<Toast>();
  const ref = useRef(state);
  const timer = useRef<number>(undefined);

  const toast = useCallback((text: string, undo?: () => void) => {
    window.clearTimeout(timer.current);
    setToast({ text, undo });
    timer.current = window.setTimeout(() => setToast(undefined), 5000);
  }, []);

  const update = useCallback(<T,>(change: (draft: AppState) => T): T => {
    const draft = structuredClone(ref.current);
    draft.now = draft.demoDate ?? toLocal(new Date());
    const result = change(draft);
    draft.now = draft.demoDate ?? toLocal(new Date()); // the change may pick another demo date
    ref.current = draft;
    setState(draft);
    return result;
  }, []);

  const reset = useCallback(() => {
    ref.current = seed();
    setState(ref.current);
    toast('Demo data reset.');
  }, [toast]);

  // Keep the clock moving while no demo date is chosen.
  useEffect(() => {
    const tick = window.setInterval(() => {
      if (!ref.current.demoDate && ref.current.now !== toLocal(new Date())) update(() => {});
    }, 15_000);
    return () => window.clearInterval(tick);
  }, [update]);

  useEffect(() => {
    try {
      localStorage.setItem(KEY, JSON.stringify(state));
    } catch {
      toast('Browser storage is full. Recent changes will be lost on refresh.');
    }
  }, [state, toast]);

  return (
    <Context.Provider value={{ state, update, reset, toast, toastMessage, dismissToast: () => setToast(undefined) }}>
      {children}
    </Context.Provider>
  );
}

export function useStore() {
  const store = useContext(Context);
  if (!store) throw new Error('StoreProvider is missing');
  return store;
}
