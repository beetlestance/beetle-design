import { useCallback, useEffect, useRef, useState } from 'react';
import { pressedKeys } from '../useReviewKeys.js';

/** Which cell the loupe shows: the one under the pointer, or the focused one. */
export type LoupeSource = 'pointer' | 'focus';

export interface LoupeState {
  source: LoupeSource;
  /** What holds it open: ⌥ always closes on release; z only after a long press; the toolbar's
      button keeps it on until pressed again, following the pointer over the grid and otherwise
      showing the focused cell. */
  hold: 'alt' | 'z' | 'button';
  since: number;
}

export interface PointerAt {
  /** The cell's `data-cell`. */
  id: string;
  x: number;
  y: number;
}

/** A z pressed longer than this is held, and closes on release; a shorter press toggles. */
const HOLD_MS = 350;

/** The magnifier's key (z, or the key the reviewer chose), not typed into a field and not
    auto-repeated. */
const magnifierKey = (event: KeyboardEvent) => !event.repeat && pressedKeys(event).includes('z');

function cellUnder(event: PointerEvent): PointerAt | null {
  const cell = event.target instanceof Element ? event.target.closest<HTMLElement>('[data-cell]') : null;
  return cell?.dataset.cell ? { id: cell.dataset.cell, x: event.clientX, y: event.clientY } : null;
}

/** Tracks the pointer over the grid and the magnifier keys: hold ⌥ over a cell, or press z
    (for the focused cell, or the one under the pointer if it moved last); Escape closes. The
    grid is given as an element, since it mounts after the screen that owns the magnifier. */
export function useLoupe(grid: HTMLElement | null) {
  const [open, setOpen] = useState<LoupeState | null>(null);
  const [pointer, setPointer] = useState<PointerAt | null>(null);
  const openRef = useRef(open);
  const pointerRef = useRef(pointer);
  const lastKey = useRef(0);
  const lastPointer = useRef(0);
  const apply = useCallback((next: LoupeState | null) => {
    openRef.current = next;
    setOpen(next);
  }, []);

  useEffect(() => {
    const el = grid;
    if (!el) return;
    const onMove = (event: PointerEvent) => {
      pointerRef.current = cellUnder(event);
      lastPointer.current = performance.now();
      if (openRef.current?.source === 'pointer') setPointer(pointerRef.current);
    };
    const onLeave = () => {
      pointerRef.current = null;
      if (openRef.current?.source !== 'pointer') return;
      if (openRef.current.hold === 'button') setPointer(null);
      else apply(null);
    };
    el.addEventListener('pointermove', onMove, { passive: true });
    el.addEventListener('pointerleave', onLeave);
    return () => {
      el.removeEventListener('pointermove', onMove);
      el.removeEventListener('pointerleave', onLeave);
    };
  }, [grid, apply]);

  useEffect(() => {
    // The place of the key that opened it, so its release is found whatever the key types.
    let heldCode = '';
    const start = (source: LoupeSource, hold: LoupeState['hold']) => {
      setPointer(pointerRef.current);
      apply({ source, hold, since: performance.now() });
    };
    const onZ = (event: KeyboardEvent) => {
      event.preventDefault();
      if (openRef.current) return apply(null);
      const byPointer = pointerRef.current !== null && lastPointer.current > lastKey.current;
      start(byPointer ? 'pointer' : 'focus', 'z');
    };
    const onDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && openRef.current) return apply(null);
      if (event.key === 'Alt' && !event.repeat && pointerRef.current) return start('pointer', 'alt');
      if (magnifierKey(event)) {
        heldCode = event.code;
        return onZ(event);
      }
      if (!(event.repeat && event.code === heldCode)) lastKey.current = performance.now();
    };
    const onUp = (event: KeyboardEvent) => {
      const o = openRef.current;
      if (!o) return;
      const long = performance.now() - o.since > HOLD_MS;
      if ((event.key === 'Alt' && o.hold === 'alt') || (event.code === heldCode && o.hold === 'z' && long)) apply(null);
    };
    const onBlur = () => openRef.current?.hold === 'alt' && apply(null);
    document.addEventListener('keydown', onDown);
    document.addEventListener('keyup', onUp);
    window.addEventListener('blur', onBlur);
    return () => {
      document.removeEventListener('keydown', onDown);
      document.removeEventListener('keyup', onUp);
      window.removeEventListener('blur', onBlur);
    };
  }, [apply]);

  const toggle = useCallback(() => {
    if (openRef.current) return apply(null);
    setPointer(pointerRef.current);
    apply({ source: 'pointer', hold: 'button', since: performance.now() });
  }, [apply]);
  return { open, pointer, toggle, close: useCallback(() => apply(null), [apply]) };
}
