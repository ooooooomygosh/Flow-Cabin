// A very small store: get, set, subscribe, and a hook that re-renders only when the picked value changes.
import { useSyncExternalStore, useRef } from 'react';

export interface Store<T extends object> {
  get(): T;
  set(patch: Partial<T> | ((s: T) => Partial<T>)): void;
  subscribe(fn: (s: T, prev: T) => void): () => void;
  /** React hook. `pick` may build a new array or object: results are compared one level deep. */
  use(): T;
  use<R>(pick: (s: T) => R): R;
}

export function createStore<T extends object>(initial: T): Store<T> {
  let state = initial;
  const subs = new Set<(s: T, prev: T) => void>();
  const store: Store<T> = {
    get: () => state,
    set(patch) {
      const p = typeof patch === 'function' ? patch(state) : patch;
      let changed = false;
      for (const k in p) if (!Object.is(p[k], state[k])) { changed = true; break; }
      if (!changed) return;
      const prev = state;
      state = { ...state, ...p };
      for (const fn of [...subs]) fn(state, prev);
    },
    subscribe(fn) { subs.add(fn); return () => { subs.delete(fn); }; },
    use<R>(pick?: (s: T) => R) { return useStore(store, pick as ((s: T) => R) | undefined) as R; },
  };
  return store;
}

function useStore<T extends object, R>(store: Store<T>, pick?: (s: T) => R): R | T {
  const last = useRef<{ v: R | T } | null>(null);
  const snap = () => {
    const v = pick ? pick(store.get()) : store.get();
    if (last.current && shallow(last.current.v, v)) return last.current.v;
    last.current = { v };
    return v;
  };
  return useSyncExternalStore(store.subscribe as (fn: () => void) => () => void, snap, snap);
}

export function shallow(a: unknown, b: unknown): boolean {
  if (Object.is(a, b)) return true;
  if (typeof a !== 'object' || typeof b !== 'object' || !a || !b) return false;
  if (Array.isArray(a) !== Array.isArray(b)) return false;
  const ka = Object.keys(a), kb = Object.keys(b);
  if (ka.length !== kb.length) return false;
  for (const k of ka) if (!Object.is((a as Record<string, unknown>)[k], (b as Record<string, unknown>)[k])) return false;
  return true;
}
