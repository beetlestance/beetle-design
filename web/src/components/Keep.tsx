/* What is shown stays until what replaces it has its pictures. A change of `id` draws the new one
   unseen over the old, and it takes the old one's place once nothing in it is on its way. */
import { useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { growFrom } from './boardMoves.js';
import { CAP } from './drawn.js';
import { EASE, seconds, still } from './motion.js';

const ready = (element: Element) =>
  !element.querySelector('[data-pending]') && [...element.querySelectorAll('img')].every((image) => image.complete);

/** One stage gives way to another: the new one comes in as the old one goes. */
function cross(next: HTMLElement): Promise<unknown> {
  const timing = {
    duration: seconds('move') * 1000,
    easing: `cubic-bezier(${EASE.join(', ')})`,
    fill: 'both',
  } as const;
  // Whole until the new one covers most of it, so that nothing behind the two shows through.
  next.previousElementSibling?.animate({ opacity: [1, 1, 0] }, timing);
  return next.animate({ opacity: [0, 1] }, timing).finished;
}

export function Keep(props: {
  id: string;
  className: string;
  /** Whether the two change places over a moment, for boards; words would be read through each other. */
  fades?: boolean;
  children: ReactNode;
}) {
  const { id, className, fades = false, children } = props;
  const [shown, setShown] = useState(id);
  const same = id === shown;
  // What was last drawn of the one on view, to stand while the next is on its way.
  const last = useRef(children);
  const [next, setNext] = useState<HTMLDivElement | null>(null);
  useLayoutEffect(() => {
    if (same) last.current = children;
  });
  useLayoutEffect(() => {
    if (!next) return undefined;
    const asked = performance.now();
    // The one on view, which `cross` fades: it stays on the page when a second press takes this away.
    const under = next.previousElementSibling;
    let frame = 0;
    let gone = false;
    const show = () => void (gone || setShown(id));
    const look = () => {
      if (!ready(next) && performance.now() - asked <= CAP) return void (frame = requestAnimationFrame(look));
      // Boards change places over a moment after a key too.
      if (!fades || still()) return show();
      if (under) growFrom(under, next);
      void cross(next).then(show, () => {});
    };
    frame = requestAnimationFrame(look);
    return () => {
      gone = true;
      cancelAnimationFrame(frame);
      for (const one of [next, under].flatMap((side) => side?.getAnimations() ?? [])) one.cancel();
    };
  }, [next, id, fades]);
  return (
    <div className="kept">
      {!same && (
        <div key={shown} className={className}>
          {last.current}
        </div>
      )}
      <div
        key={id}
        ref={same ? undefined : setNext}
        className={same ? className : `${className} is-coming`}
        inert={!same}
      >
        {children}
      </div>
    </div>
  );
}
