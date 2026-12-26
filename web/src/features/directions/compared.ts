/* What is known of which states each variant changes: looks different at, from the version it began
   from. Pure. */
import type { Design } from '../design/model.js';
import type { Direction } from './data.js';
import { statesOf } from './model.js';

export interface ScreenLooks {
  /** Its states, content or themes are others, whatever each state looks like. */
  changed: boolean;
  differs: Set<string>;
  /** Could not be compared: neither different nor the same. */
  unread: Set<string>;
  comparing: Set<string>;
}

export interface Compared {
  /** Something is still being drawn or read. */
  settling: boolean;
  /** The variant's design, once read. */
  design: Design | undefined;
  /** The variant could not be read or asked about. */
  failed: boolean;
  /** A screen that is not here looks the same. */
  screens: Map<string, ScreenLooks>;
}

/** By direction id; one not yet read is absent. */
export type ComparedBy = ReadonlyMap<string, Compared | undefined>;

export type Looks = 'same' | 'differs' | 'unread' | 'comparing';

export function looksAt(compared: Compared | undefined, screen: string, state: string | undefined): Looks {
  if (!compared) return 'comparing';
  if (compared.failed) return 'unread';
  const found = compared.screens.get(screen);
  if (!found) return 'same';
  if (state === undefined) return found.changed ? 'differs' : 'same';
  if (found.differs.has(state)) return 'differs';
  if (found.unread.has(state)) return 'unread';
  return found.comparing.has(state) ? 'comparing' : 'same';
}

/** As `looksAt`; a screen the variant is not listed to change needs no drawing to be the same. */
export const looksOfVariant = (by: ComparedBy, direction: Direction, screen: string, state: string | undefined) =>
  direction.differs.includes(screen) ? looksAt(by.get(direction.id), screen, state) : 'same';

/** The designs on view, today's first: together they have every state there is. */
export const designsOf = (today: Design, by: ComparedBy, directions: readonly Direction[]) => [
  today,
  ...directions.map((d) => by.get(d.id)?.design),
];

/** The first state one of `directions` is known to change: on the screen `from`, else in the order
    the side panel lists them. */
export function firstDiffering(
  by: ComparedBy,
  directions: readonly Direction[],
  at: { screens: readonly { id: string }[]; designs: readonly (Design | undefined)[]; from: string },
) {
  const ids = at.screens.map((s) => s.id);
  for (const screen of [at.from, ...ids]) {
    const state = statesOf(at.designs, screen).find((s) =>
      directions.some((d) => looksOfVariant(by, d, screen, s.id) === 'differs'),
    );
    if (state) return { screen, state: state.id };
  }
  return undefined;
}
