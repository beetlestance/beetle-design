/* Keeps the comment box off what is being commented on. What is chosen says so in the page with
   `data-chosen="fx fy"` (the pressed point, as fractions of its own box) and `data-keep` (pixels to
   keep clear around it). Read each frame, so the box follows scroll, zoom, the window and the
   panels; it moves only when the answer changes. */
import { useEffect, useState, type CSSProperties, type RefObject } from 'react';
import { bandOf, cornerAway, placeBeside, type Edges, type Side, type Size } from './place.js';

const GAP = 8;
const SIDES: Side[] = ['right', 'left', 'above', 'below'];

const overlap = (a: Edges, b: Edges): Edges => ({
  left: Math.max(a.left, b.left),
  top: Math.max(a.top, b.top),
  right: Math.min(a.right, b.right),
  bottom: Math.min(a.bottom, b.bottom),
});

/** The part of the chosen thing that is on screen with its margin, and the pressed point. */
function chosenNow(view: Size) {
  const mark = document.querySelector<HTMLElement>('[data-chosen]');
  if (!mark) return undefined;
  const r = mark.getBoundingClientRect();
  const [fx = 0.5, fy = 0.5] = (mark.dataset.chosen ?? '').split(' ').map(Number);
  const keep = Number(mark.dataset.keep ?? 0);
  const picture = mark.parentElement?.getBoundingClientRect() ?? r;
  const seen = overlap(picture, { left: 0, top: 0, right: view.width, bottom: view.height });
  const target = overlap(seen, {
    left: r.left - keep,
    top: r.top - keep,
    right: r.right + keep,
    bottom: r.bottom + keep,
  });
  if (target.right < target.left || target.bottom < target.top) return undefined;
  return { target, point: { x: r.left + fx * r.width, y: r.top + fy * r.height } };
}

/** The band less the open side panels: at its side, or under the picture on a narrow window. */
export function clearOfPanels(band: Edges, view: Size): Edges {
  const free = { ...band };
  for (const panel of document.querySelectorAll('.rv-comments, .dz-rail')) {
    const r = panel.getBoundingClientRect();
    if (r.width === 0) continue;
    if (r.width > view.width / 2) {
      free.bottom = Math.min(free.bottom, r.top - GAP);
      continue;
    }
    if (r.left + r.width / 2 < view.width / 2) free.left = Math.max(free.left, r.right + GAP);
    else free.right = Math.min(free.right, r.left - GAP);
  }
  return free;
}

/** Beside the chosen thing: clear of the panels, else over one, else in the farthest corner. */
function styleFor(card: HTMLElement): CSSProperties | undefined {
  const view = { width: window.innerWidth, height: window.innerHeight };
  const chosen = chosenNow(view);
  if (!chosen) return undefined;
  const band = bandOf(view);
  const free = clearOfPanels(band, view);
  const size = { width: card.offsetWidth, height: Math.min(card.scrollHeight, band.bottom - band.top) };
  const how = { sides: SIDES, gap: GAP };
  const spot =
    placeBeside(chosen.target, size, free, how) ??
    placeBeside(chosen.target, size, band, how) ??
    cornerAway(chosen.point, size, free.right - free.left < size.width ? band : free);
  return {
    left: Math.round(spot.left),
    top: Math.round(spot.top),
    bottom: 'auto',
    transform: 'none',
    maxHeight: band.bottom - band.top,
    overflow: 'auto',
  };
}

/** Unseen while its place is being found, so that it never shows in one place and then another;
    taking the animation off too lets it start once there. */
const UNPLACED: CSSProperties = { opacity: 0, animation: 'none' };
/** How long the place is waited for, in ms: the page says where its parts are a moment after. */
const WAIT = 200;

/** The comment box's place; undefined leaves it where the stylesheet puts it (nothing chosen).
    While the chosen thing is scrolled out of sight the box stays where it was. */
export function useBesideChosen(card: RefObject<HTMLElement | null>, chosen: boolean): CSSProperties | undefined {
  const [style, setStyle] = useState<CSSProperties>();
  useEffect(() => {
    let last = '';
    let frame = 0;
    const resize = () => {
      // An offscreen pin has no new position. Release its old coordinates after browser zoom.
      last = '';
      setStyle(undefined);
    };
    window.addEventListener('resize', resize);
    const opened = performance.now();
    const follow = () => {
      const next = card.current ? styleFor(card.current) : undefined;
      const key = JSON.stringify(next) ?? '';
      // Kept when the chosen thing is out of sight.
      if (key !== last && next) {
        last = key;
        setStyle(next);
      } else if (!last && performance.now() - opened > WAIT) setStyle((was) => was ?? {});
      frame = requestAnimationFrame(follow);
    };
    frame = requestAnimationFrame(follow);
    return () => {
      window.removeEventListener('resize', resize);
      cancelAnimationFrame(frame);
    };
  }, [card]);
  return chosen ? (style ?? UNPLACED) : undefined;
}
