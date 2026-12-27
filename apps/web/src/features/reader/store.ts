import { useSyncExternalStore } from "react";

/** State that lives outside React, for the engines and the settings. */
export class Store<State extends object> {
  readonly #listeners = new Set<() => void>();
  constructor(public now: State) {}

  set(change: Partial<State>) {
    this.now = { ...this.now, ...change };
    for (const listener of this.#listeners) listener();
  }
  subscribe = (listener: () => void) => {
    this.#listeners.add(listener);
    return () => void this.#listeners.delete(listener);
  };
}

export const useStore = <State extends object>(store: Store<State>) =>
  useSyncExternalStore(store.subscribe, () => store.now);
