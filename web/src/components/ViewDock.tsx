/* The bottom bar's inside, the same on every view that draws a page or a screenshot: its groups
   stand in this order with a line between them. A view leaves out a group it cannot use. */
import type { ReactNode } from 'react';
import { Sep } from './Segment.js';

const ORDER = [
  /** Shows or hides the side panel. */
  'panel',
  /** Theme and content. */
  'look',
  /** Desktop, tablet, phone, then the width in pixels. */
  'size',
  'zoom',
  'surround',
  /** Focus and pin. */
  'view',
  /** How many screens of variants are picked, and making a version from them. */
  'picks',
  'compare',
  /** What a press on the page does: comment, inspect or play. */
  'play',
  /** While playing: Back, Restart, the flows and Full screen. */
  'playing',
  /** After a move of Play: Replay and its speed. */
  'moved',
  /** Status, such as an agent editing. */
  'note',
] as const;

export type DockGroups = Partial<Record<(typeof ORDER)[number], ReactNode>>;

export function ViewDock({ groups }: { groups: DockGroups }) {
  return (
    <div className="rv-dock" role="group" aria-label="View">
      {ORDER.filter((key) => Boolean(groups[key])).map((key, i) => (
        // Takes no box of its own; named so that a narrow bar can leave a group out with its line.
        <span key={key} className={`dock-part is-${key}`}>
          {i > 0 && <Sep />}
          {groups[key]}
        </span>
      ))}
    </div>
  );
}

/** Sizes in the order every bar shows them: desktop first. */
export const bySize = <T extends { width: number }>(viewports: readonly T[]) =>
  [...viewports].sort((a, b) => b.width - a.width);
