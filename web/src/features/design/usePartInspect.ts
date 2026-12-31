/* Inspect where a component or a Stylesheet page is on the stage: as on a screen, with Play off. */
import type { Mode, Off } from '../../components/Modes.js';
import { useReviewKeys } from '../review/useReviewKeys.js';
import { useInspect } from './useInspect.js';
import type { ReviewView } from './useReviewView.js';
import { toMode } from './view.js';

export const PART_OFF: Partial<Record<Mode, Off>> = {
  play: { name: 'Play: open a screen', why: 'Open a screen to play it' },
};

/** `d`, and what Inspect holds of what is on the stage. */
export function usePartInspect(view: ReviewView, place: string) {
  useReviewKeys({ d: () => view.toggle('inspect') });
  return useInspect({ place, on: view.inspect, leave: () => view.change({ inspect: undefined }) });
}

/** The dock's modes there. */
export const partModes = (view: ReviewView) => ({
  mode: view.inspect ? ('inspect' as const) : ('comment' as const),
  onMode: (mode: Mode) => view.change(toMode(mode)),
  off: PART_OFF,
});
