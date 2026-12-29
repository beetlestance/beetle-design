/* The side panel keeps the row on view in sight: when the current row changes, however it did, or its
   list is made anew, the panel's own scroller brings it in. A row that is already whole in view stays
   where it is, and neither the page nor the focus is touched. */
import { useEffect, useRef, type RefObject } from 'react';
import { atOnce } from './motion.js';

/** Room for the rows beside it. */
const AROUND = 40;
/** Frames the list is given to come to rest: screens folding, a panel on its way to its size. */
const WAIT = 40;

const CURRENT = '[data-row]:is([aria-current="true"], [aria-current="step"])';

interface Seen {
  place: string;
  scroller: Element;
}

const placeOf = (row: Element) =>
  `${row.closest<HTMLElement>('[data-screen]')?.dataset.screen ?? ''}/${(row as HTMLElement).dataset.row}`;

/** What of the scroller is not under the steps at its foot. */
function roomOf(scroller: Element) {
  const { top, bottom } = scroller.getBoundingClientRect();
  const foot = scroller.querySelector(':scope > .st-steps')?.getBoundingClientRect();
  return { top, bottom: foot ? Math.min(bottom, foot.top) : bottom };
}

function show(row: Element, scroller: Element) {
  const at = row.getBoundingClientRect();
  const room = roomOf(scroller);
  const above = at.top < room.top - 0.5;
  if (!above && at.bottom <= room.bottom + 0.5) return;
  const by = above ? at.top - room.top - AROUND : at.bottom - room.bottom + AROUND;
  scroller.scrollBy?.({ top: by, behavior: atOnce() ? 'instant' : 'smooth' });
}

export function useShowCurrent(rail: RefObject<HTMLElement | null>) {
  const seen = useRef<Seen>(undefined);
  useEffect(() => {
    const panel = rail.current;
    if (!panel) return undefined;
    let frame = 0;
    const look = (stood: string, left: number) => {
      const row = panel.querySelector(CURRENT);
      // Folded away, or the panel hidden: the row last seen stays the one known.
      if (!row || row.getClientRects().length === 0) return;
      const scroller = row.closest('.st-secbody') ?? panel;
      const place = placeOf(row);
      if (seen.current?.place === place && seen.current.scroller === scroller) return;
      const stands = `${row.getBoundingClientRect().top + scroller.scrollTop} ${scroller.clientHeight}`;
      const moving = stands !== stood || panel.classList.contains('is-gliding');
      if (moving && left > 0) return void (frame = requestAnimationFrame(() => look(stands, left - 1)));
      seen.current = { place, scroller };
      show(row, scroller);
    };
    const changed = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => look('', WAIT));
    };
    const watch = new MutationObserver(changed);
    watch.observe(panel, { subtree: true, childList: true, attributeFilter: ['aria-current'] });
    changed();
    return () => {
      watch.disconnect();
      cancelAnimationFrame(frame);
    };
  }, [rail]);
}
