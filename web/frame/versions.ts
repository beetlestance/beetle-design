import type { LoadPayload, Shared, SharedRef } from './protocol.js';

export type Targets = { root: HTMLElement; lists: Element[]; rows: Element[][]; bindings: Element[] };

/** The comparison worker alone retains expanded markup between drawings. */
export interface Templates {
  compact: (root: HTMLElement, p: LoadPayload, lap: (name: string) => void) => boolean;
  clone: (page: LoadPayload) => Targets | undefined;
  remember: (page: LoadPayload, root: HTMLElement) => Targets | undefined;
}

// The viewer holds one version. Only the isolated comparison frame alternates
// between two versions, each with its own immutable dictionary.
const held = new Map<number, Shared>();

export function version(shared: SharedRef, capacity: 1 | 2) {
  if (shared.content) {
    held.set(shared.id, shared.content);
    if (held.size > capacity) held.delete(held.keys().next().value as number);
  }
  return held.get(shared.id);
}
