/* The bottom bar's inside, the same on every view that draws a page or a screenshot: its groups
   stand in this order with a line between them. A view leaves out a group it cannot use. */
import { useLayoutEffect, useRef, type ReactNode } from 'react';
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
  /** Status, such as an agent editing. */
  'note',
] as const;

export type DockGroups = Partial<Record<(typeof ORDER)[number], ReactNode>>;

/** Tells the page how high the bar is, one row or two, so that the side panels end just above it
    (styles/frame.css). */
function useBarHeight() {
  const ref = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const bar = ref.current;
    if (!bar) return undefined;
    const { style } = document.documentElement;
    const tell = () => style.setProperty('--bar-height', `${bar.offsetHeight}px`);
    tell();
    const sized = new ResizeObserver(tell);
    sized.observe(bar);
    return () => {
      sized.disconnect();
      style.removeProperty('--bar-height');
    };
  }, []);
  return ref;
}

export function ViewDock({ groups }: { groups: DockGroups }) {
  const ref = useBarHeight();
  return (
    <div ref={ref} className="rv-dock" role="group" aria-label="View">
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
