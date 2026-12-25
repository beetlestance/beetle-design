/* The bottom bar's inside, the same on every view that draws a page or a screenshot: its groups
   stand in this order with a line between them. A view leaves out a group it cannot use. */
import { Fragment, type ReactNode } from 'react';
import { Sep, useScrollFade } from './Segment.js';

const ORDER = [
  /** Shows the side panel where it is a sheet. */
  'panel',
  /** Theme and content. */
  'look',
  /** Desktop, tablet, phone, then the width in pixels. */
  'size',
  'zoom',
  'surround',
  /** Focus and pin. */
  'view',
  'compare',
  /** Runs the prototype. */
  'play',
  /** Status, such as an agent editing. */
  'note',
] as const;

export type DockGroups = Partial<Record<(typeof ORDER)[number], ReactNode>>;

export function ViewDock({ groups }: { groups: DockGroups }) {
  const scroll = useScrollFade();
  return (
    <div className="rv-dock" role="group" aria-label="View">
      <div ref={scroll.ref} className="dock-scroll" data-fade={scroll.fade} onScroll={scroll.update}>
        {ORDER.filter((key) => Boolean(groups[key])).map((key, i) => (
          <Fragment key={key}>
            {i > 0 && <Sep />}
            {groups[key]}
          </Fragment>
        ))}
      </div>
    </div>
  );
}

/** Sizes in the order every bar shows them: desktop first. */
export const bySize = <T extends { width: number }>(viewports: readonly T[]) =>
  [...viewports].sort((a, b) => b.width - a.width);
