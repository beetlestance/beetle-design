/* Picks: for a screen, the variant its next version takes it from. Kept in this browser, per design,
   until used or removed. One that is closed, or no longer changes its screen, is left out. */
import { useState } from 'react';
import type { Direction } from './data.js';

/** A direction id per screen id. */
export type Picks = Record<string, string>;

const keyOf = (project: string) => `beetle-design.picks.${project}`;

function read(project: string): Picks {
  try {
    const kept: unknown = JSON.parse(localStorage.getItem(keyOf(project)) ?? '{}');
    if (typeof kept !== 'object' || kept === null) return {};
    return Object.fromEntries(Object.entries(kept).filter(([, id]) => typeof id === 'string')) as Picks;
  } catch {
    return {};
  }
}

export function usePicks(project: string, directions: readonly Direction[]) {
  const [kept, setKept] = useState(() => read(project));
  const open = new Map(directions.filter((d) => d.state === 'open').map((d) => [d.id, d]));
  const picks: Picks = Object.fromEntries(
    Object.entries(kept).filter(([screen, id]) => open.get(id)?.differs.includes(screen)),
  );
  const keep = (next: Picks) => {
    setKept(next);
    try {
      localStorage.setItem(keyOf(project), JSON.stringify(next));
    } catch {
      // Storage is off or full: the picks last until the page reloads.
    }
  };
  const without = (screen: string) => Object.fromEntries(Object.entries(picks).filter(([id]) => id !== screen));
  return {
    picks,
    /** Picks the variant for the screen, or takes the pick back. */
    toggle: (screen: string, id: string) => keep(picks[screen] === id ? without(screen) : { ...picks, [screen]: id }),
    remove: (screen: string) => keep(without(screen)),
    clear: () => keep({}),
  };
}

export type Picking = ReturnType<typeof usePicks>;
