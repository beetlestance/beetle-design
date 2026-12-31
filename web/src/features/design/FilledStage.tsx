/* A stage whose board takes its size from the room, as a Stylesheet page's and a component's do.
   The drawing on view stays where it was, as it was, until the next one is drawn at its final size
   and scale; then they change places in one frame. */
import { useCallback, useLayoutEffect, useRef, useState, type ReactNode, type RefObject } from 'react';
import { resize } from '../../components/boardMoves.js';
import { still } from '../../components/motion.js';
import { useFit } from './useFit.js';

export interface Filled {
  room: { width: number; height: number };
  wide: number;
  /** Names the board of this drawing, so that the next one is not taken for it (boardMoves.ts). */
  name: string;
}

/** What a stage measured by FilledStage marks its board with: it fills the stage, and which drawing
    of it this is. */
export const fills = (fit: Filled | undefined) => ({ 'data-fills': true, 'data-board': fit?.name });

/** The longest the old drawing stays for one that does not settle. */
const CAP = 1500;
/** Frames without a change after which a drawing is taken to be finished: what it measures of itself
    comes back within them. */
const QUIET = 4;

/** How the drawing under `node` stands; null while part of it is on its way. */
function drawnAs(node: Element): string | null {
  if (node.querySelector('[data-pending], [data-unsettled]')) return null;
  const sized = node.querySelectorAll('.dz-fig, .dz-fw, .cp-page, iframe');
  return [...sized].map((one) => one.getAttribute('style')).join('|');
}

/** Calls `done` once what is drawn under `node` has settled, or after `CAP`. */
function whenSettled(node: Element, done: () => void): () => void {
  const asked = performance.now();
  let said: string | null = null;
  let quiet = 0;
  let frame = 0;
  const look = () => {
    const now = drawnAs(node);
    quiet = now !== null && now === said ? quiet + 1 : 0;
    said = now;
    if (quiet >= QUIET || performance.now() - asked > CAP) return done();
    frame = requestAnimationFrame(look);
  };
  frame = requestAnimationFrame(look);
  return () => cancelAnimationFrame(frame);
}

/** The new board goes from the old one's box to its own. */
function move(old: Element, next: Element) {
  const from = old.querySelector('.dz-fw')?.getBoundingClientRect();
  const to = next.querySelector<HTMLElement>('.dz-fw');
  if (from && to && !still()) resize(to, from);
}

interface Shown {
  id: string;
  of: string;
  n: number;
}

/** Where the stage's room was while the drawing on view was made for it, and its holding there once
    the room has changed. */
function useStood(box: RefObject<HTMLDivElement | null>, same: boolean, width: number) {
  const stood = useRef<DOMRect>(undefined);
  useLayoutEffect(() => {
    const at = box.current?.getBoundingClientRect();
    // A room that has just changed is not the one this drawing was made for.
    if (same && at && Math.abs(at.width - width) < 1) stood.current = at;
  });
  return useCallback(
    (old: HTMLElement) => {
      const now = box.current?.getBoundingClientRect();
      const was = stood.current;
      if (!now || !was) return;
      const at = { left: was.left - now.left, top: was.top - now.top, width: was.width, height: was.height };
      for (const [key, value] of Object.entries(at)) old.style.setProperty(key, `${value}px`);
    },
    [box],
  );
}

const captionRoom = (bare: boolean | undefined) => (bare ? { caption: 0 } : {});

export function FilledStage(props: {
  /** The page on the stage. */
  of: string;
  /** Given where the board is measured and drawn again for another room: a change of this or of the
      room is drawn out of sight too. Without it the frame on view takes the new room itself. */
  anew?: string | undefined;
  viewport: { width: number; height: number };
  /** The line above the page is not shown, so no room is kept for it. */
  bare?: boolean;
  children: (fit: Filled) => ReactNode;
}) {
  const { of, anew, viewport, bare, children } = props;
  const { ref, room, wide } = useFit(viewport.width, viewport.height, undefined, captionRoom(bare));
  const box = useRef<HTMLDivElement | null>(null);
  const both = useCallback(
    (node: HTMLDivElement | null) => {
      box.current = node;
      ref(node);
    },
    [ref],
  );
  const id = anew === undefined ? of : `${of} ${anew} ${room.width}x${room.height}`;
  const [shown, setShown] = useState<Shown>();
  if (!shown && room.width > 0) setShown({ id, of, n: 0 });
  const at = shown ?? { id, of, n: 0 };
  const same = at.id === id;
  const n = same ? at.n : at.n + 1;
  const drawing = shown ? children({ room, wide, name: `filled ${n} ${of}` }) : null;
  const last = useRef(drawing);
  const [next, setNext] = useState<HTMLDivElement | null>(null);
  const hold = useStood(box, same, room.width);
  useLayoutEffect(() => {
    if (same) last.current = drawing;
  });
  useLayoutEffect(() => {
    const old = next?.previousElementSibling;
    if (!next || !(old instanceof HTMLElement)) return undefined;
    hold(old);
    const stop = whenSettled(next, () => {
      // Another page is just there; the same page in another room goes to its new box.
      if (at.of === of) move(old, next);
      setShown({ id, of, n: at.n + 1 });
    });
    return () => {
      stop();
      old.removeAttribute('style');
    };
  }, [next, id]);
  return (
    <div className="kept is-filled" ref={both}>
      {!same && (
        <div key={at.n} className="dz-kept is-held" inert>
          {last.current}
        </div>
      )}
      <div key={n} ref={same ? undefined : setNext} className={same ? 'dz-kept' : 'dz-kept is-coming'} inert={!same}>
        {drawing}
      </div>
    </div>
  );
}
