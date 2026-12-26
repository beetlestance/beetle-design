/* The layer of the Matrix's pooled pages (`pool.ts`), inside the grid's scrolled content: scrolling
   moves them with their cells. A page lies over its cell's placeholder and under its link. */
import { useCallback, useRef, memo, useEffect, useLayoutEffect, useState, useSyncExternalStore } from 'react';
import type { Frame } from '../review/useViewPrefs.js';
import { releaseWhenHidden } from './kept.js';
import { LiveFrame } from './LiveFrame.js';
import { createPool, type FramePoolStore } from './pool.js';
import type { CellSpec, Slot } from './poolSlots.js';

/** One Matrix's pool, over the grid it scrolls in. */
export function useFramePool(grid: HTMLElement | null, frame: Frame | undefined) {
  const [pool] = useState(createPool);
  useLayoutEffect(() => pool.stand(frame), [pool, frame]);
  useLayoutEffect(() => (grid ? pool.attach(grid) : undefined), [pool, grid]);
  useEffect(() => releaseWhenHidden(pool.release), [pool]);
  return pool;
}

/** Has the element `ref` is given drawn by the pool; `spec` undefined for a cell with no page. */
export function usePooled(pool: FramePoolStore, spec: CellSpec | undefined) {
  const cell = useRef<HTMLElement | null>(null);
  const ref = useCallback(
    (node: HTMLElement | null) => {
      if (cell.current) pool.leave(cell.current);
      cell.current = node;
    },
    [pool],
  );
  useLayoutEffect(() => {
    if (!cell.current) return;
    if (spec) pool.join(cell.current, spec);
    else pool.leave(cell.current);
  }, [pool, spec]);
  return ref;
}

const classOf = ({ cell, shown, place }: Slot) =>
  ['dz-slot', !cell && 'is-free', shown && 'is-shown', place?.end && `is-${place.end}`].filter(Boolean).join(' ');

const PooledPage = memo(function PooledPage({ slot, pool }: { slot: Slot; pool: FramePoolStore }) {
  const { held, cell, place } = slot;
  const box =
    cell && place
      ? { width: place.width, height: place.height, transform: `translate(${place.x}px, ${place.y}px)` }
      : { width: 0, height: 0 };
  return (
    <div className={classOf(slot)} style={box}>
      {held && (
        <div className="dz-cell-page" style={{ left: place?.left ?? 0 }}>
          <LiveFrame
            payload={held.payload}
            turn={held.turn}
            width={held.viewport.width}
            height={held.viewport.height}
            scale={place?.scale ?? 1}
            title={held.label}
            onResult={(result) => pool.answered(slot.id, result)}
            inert
            still
          />
        </div>
      )}
    </div>
  );
});

export function FramePool({ pool }: { pool: FramePoolStore }) {
  const slots = useSyncExternalStore(pool.subscribe, pool.slots);
  return (
    // Out of the reading order: each cell's link names it.
    <div className="dz-pool" aria-hidden="true">
      {slots.map((slot) => (
        <PooledPage key={slot.id} slot={slot} pool={pool} />
      ))}
    </div>
  );
}
