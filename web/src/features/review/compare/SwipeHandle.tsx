/* Swipe's handle, over two screenshots (Swipe.tsx) or two live pages (design/LiveOverlay.tsx): an
   ARIA slider that ← and → move 5 % and Home and End take to the edges, and that the pointer drags
   from anywhere on the box. */
import { useRef, useState, type KeyboardEvent, type PointerEvent } from 'react';

const STEP = 5;
const KEYS: Record<string, (at: number) => number> = {
  ArrowLeft: (at) => at - STEP,
  ArrowRight: (at) => at + STEP,
  ArrowDown: (at) => at - STEP,
  ArrowUp: (at) => at + STEP,
  Home: () => 0,
  End: () => 100,
};
const clamp = (v: number) => Math.max(0, Math.min(100, Math.round(v)));

export function useSwipeHandle(start: number) {
  const [at, setAt] = useState(start);
  const dragging = useRef(false);
  const fromPointer = (event: PointerEvent<HTMLDivElement>) => {
    const box = event.currentTarget.getBoundingClientRect();
    if (box.width > 0) setAt(clamp(((event.clientX - box.left) / box.width) * 100));
  };
  return {
    at,
    onKeyDown: (event: KeyboardEvent<HTMLDivElement>) => {
      const move = KEYS[event.key];
      if (!move) return;
      // Handled here: the page's ← and → (previous and next case) leave a handled key alone.
      event.preventDefault();
      setAt((now) => clamp(move(now)));
    },
    pointer: {
      onPointerDown: (event: PointerEvent<HTMLDivElement>) => {
        if ((event.target as Element).closest('button')) return;
        dragging.current = true;
        event.currentTarget.setPointerCapture?.(event.pointerId);
        fromPointer(event);
      },
      onPointerMove: (event: PointerEvent<HTMLDivElement>) => dragging.current && fromPointer(event),
      onPointerUp: () => (dragging.current = false),
    },
  };
}

/** "Before" of "Before · a1b2c3d": what the knob and a hatched area say. */
export const shortName = (label: string) => label.split(' · ')[0] ?? label;

/** `left` and `right` name what is on each side of the handle. */
export function SwipeHandle(props: { handle: ReturnType<typeof useSwipeHandle>; left: string; right: string }) {
  const { handle, left, right } = props;
  return (
    <div
      className="cmp-handle"
      role="slider"
      tabIndex={0}
      aria-label={`Swipe between ${left} and ${right}`}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={handle.at}
      aria-valuetext={`${handle.at}%: ${left} to the left, ${right} to the right`}
      style={{ left: `${handle.at}%` }}
      onKeyDown={handle.onKeyDown}
    >
      <span className="cmp-knob" aria-hidden="true">
        <span>◂ {shortName(left)}</span>
        <span>{shortName(right)} ▸</span>
      </span>
    </div>
  );
}
