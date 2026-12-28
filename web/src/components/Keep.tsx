/* What is shown stays until what replaces it has its pictures. A change of `id` draws the new one
   unseen over the old, and it takes the old one's place once nothing in it is on its way. */
import { useLayoutEffect, useRef, useState, type ReactNode } from 'react';

/** The longest the old one stays. */
const CAP = 1200;

const ready = (element: Element) =>
  !element.querySelector('[data-pending]') && [...element.querySelectorAll('img')].every((image) => image.complete);

export function Keep({ id, className, children }: { id: string; className: string; children: ReactNode }) {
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
    let frame = 0;
    const look = () => {
      if (ready(next) || performance.now() - asked > CAP) return setShown(id);
      frame = requestAnimationFrame(look);
    };
    frame = requestAnimationFrame(look);
    return () => cancelAnimationFrame(frame);
  }, [next, id]);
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
