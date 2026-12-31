/* What presses have laid over the state on view (docs/system/designs.md#prototype). It stands in the
   history entry, so the browser's Back undoes the last press, and it holds only while Play is on and
   that state is the one on view. */
import { useLocation } from 'react-router-dom';
import type { Spot } from './moves.js';

export interface Laid {
  screen: string;
  state: string;
  over: readonly string[];
}

/** What a history entry keeps for a place; nothing for one with nothing laid over it. */
export const laidAt = ({ screen, state, over }: Spot): { laid?: Laid } =>
  over?.length ? { laid: { screen, state, over } } : {};

/** The states laid over the one on view, the last on top. */
export function useLaid(run: boolean, screen: string, state: string): readonly string[] | undefined {
  const { laid } = (useLocation().state ?? {}) as { laid?: Laid };
  // The entry's own list, so it is the same one however often the page around it is drawn.
  return run && laid?.screen === screen && laid.state === state ? laid.over : undefined;
}
