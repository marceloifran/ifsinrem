import { useLayoutEffect, useSyncExternalStore } from "react";

export type Welcome = "back" | "new" | null;

/** Lo que la pantalla de entrada necesita saber: cuántas esperas hay a la vista y si la persona recién ingresó. */
let state: { waiting: number; welcome: Welcome } = { waiting: 0, welcome: null };
const listeners = new Set<() => void>();

const update = (next: Partial<typeof state>) => {
  state = { ...state, ...next };
  listeners.forEach((listener) => listener());
};

const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
};

export const useEntry = () => useSyncExternalStore(subscribe, () => state);

/** Avisa que la persona está ingresando, para saludarla mientras se prepara su pantalla. */
export const setWelcome = (welcome: Welcome) => update({ welcome });

/** Cada espera en pantalla se anota mientras está montada. */
export function useCountAsWaiting() {
  useLayoutEffect(() => {
    update({ waiting: state.waiting + 1 });
    return () => update({ waiting: state.waiting - 1 });
  }, []);
}
