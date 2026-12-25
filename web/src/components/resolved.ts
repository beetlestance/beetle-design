/* Whether the fold of resolved comments is open: one choice for the session, kept from screen to
   screen and never stored. Their pins show only while it is open. */
import { useSyncExternalStore } from 'react';

let open = false;
/** The resolved comment that last opened the fold, so that closing it holds while the link stays. */
let seen: string | undefined;
/** A comment being resolved from the list, until the fold has it. */
let leaving: string | undefined;
const listeners = new Set<() => void>();

const set = (next: boolean) => {
  open = next;
  listeners.forEach((listener) => listener());
};

const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => void listeners.delete(listener);
};

export const useResolvedOpen = () => useSyncExternalStore(subscribe, () => open);

export const toggleResolved = () => set(!open);

/** A link to a resolved comment, or selecting one, opens the fold. */
export function revealResolved(id: string | undefined) {
  if (id === seen) return;
  seen = id;
  if (id !== undefined) set(true);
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
