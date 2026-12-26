/* Whether the fold of resolved comments is open. Opened by the reader, it stays so from screen to
   screen for the session (never stored), and their pins show. A resolved comment that is selected, or
   that a link names, opens it only while it is, and shows its own pin alone. */
import { useSyncExternalStore } from 'react';

/** The reader opened it. */
let open = false;
/** The resolved comment that has it open for now. */
let shown: string | undefined;
/** The resolved comment that was last selected, so that closing the fold holds while the link stays. */
let seen: string | undefined;
/** A comment being resolved from the list, until the fold has it. */
let leaving: string | undefined;
const listeners = new Set<() => void>();

const set = (next: boolean, one?: string) => {
  open = next;
  shown = one;
  listeners.forEach((listener) => listener());
};

const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => void listeners.delete(listener);
};

const isOpen = () => open || shown !== undefined;

export const useResolvedOpen = () => useSyncExternalStore(subscribe, isOpen);

/** Whether a resolved comment's pin is on the picture. */
export function useResolvedPin() {
  const all = useSyncExternalStore(subscribe, () => open);
  const one = useSyncExternalStore(subscribe, () => shown);
  return (id: string) => all || id === one;
}

export const toggleResolved = () => set(!isOpen());

/** The resolved comment selected now, or that a link names; `undefined` when there is none. */
export function revealResolved(id: string | undefined) {
  if (id === seen) return;
  seen = id;
  set(open, id);
}

/** Said when the reader resolves a comment: it goes into the fold as it is, without opening it. */
export function resolving(id: string) {
  seen = id;
  leaving = id;
}

/** Whether the comment just resolved has arrived among these; answers yes once. */
export function arrived(ids: readonly string[]) {
  if (leaving === undefined || !ids.includes(leaving)) return false;
  leaving = undefined;
  return true;
}
