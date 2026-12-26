/* What a variant has been seen to change on a screen, from the version it began from
   (useVariantsChanged.ts): so that nothing counts it as a variant of a screen it draws the same, and
   Compare on variants opens on a state it changes. By its head and today's version: either moving
   forgets it. */
import { useCallback, useSyncExternalStore } from 'react';
import { shelfOf } from '../design/remembered.js';
import type { Direction } from './data.js';

export interface Seen {
  /** Every state was compared and looks the same. */
  same: boolean;
  /** The states seen to look different. */
  differs: string[];
}

const isSeen = (v: unknown): v is Seen =>
  typeof v === 'object' &&
  v !== null &&
  typeof Reflect.get(v, 'same') === 'boolean' &&
  Array.isArray(Reflect.get(v, 'differs'));
const shelf = shelfOf<Seen>('beetle-design.variant-looks.2', isSeen, 2000);

let changes = 0;
const listeners = new Set<() => void>();
const subscribe = (changed: () => void) => {
  listeners.add(changed);
  return () => void listeners.delete(changed);
};

export interface SeenAt {
  project: string;
  /** Today's design's version. */
  today: string;
}

const nameOf = ({ project, today }: SeenAt, direction: Direction, screen: string) =>
  [project, today, direction.head.id, screen].join('|');

export function rememberSeen(at: SeenAt, found: (Seen & { direction: Direction; screen: string })[]) {
  let wrote = false;
  for (const { direction, screen, same, differs } of found) {
    const name = nameOf(at, direction, screen);
    const next: Seen = { same, differs };
    if (JSON.stringify(shelf.get(name)) === JSON.stringify(next)) continue;
    shelf.put(name, next);
    wrote = true;
  }
  if (!wrote) return;
  changes += 1;
  for (const changed of listeners) changed();
}

/** What is already known of a variant on a screen. */
export function useSeen(project: string, today: string) {
  const version = useSyncExternalStore(subscribe, () => changes);
  return useCallback(
    (direction: Direction, screen: string) => shelf.get(nameOf({ project, today }, direction, screen)),
    [project, today, version],
  );
}
