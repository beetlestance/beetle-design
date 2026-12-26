/* How far a component's drawings reach, from the rects the frame reports, and the scale that fits
   them into the stage: never below 1:1 unless they do not fit, and up to twice for small ones. */
import { useEffect, useRef, useState } from 'react';
import { anchorKey, type Anchor, type Rect } from '../../../frame/protocol.js';
import { EDGE } from './componentBoard.js';

const MOST = 2;
const LEAST = 0.05;
/** Times the same page may be measured anew, so that a design sized by the frame cannot loop. */
const TRIES = 3;

export interface Extent {
  width: number;
  height: number;
}

interface Measure {
  cells: Anchor[];
  parts: Anchor[];
  rects: Record<string, Rect[]>;
  /** The frame's size in the page's pixels: a part as large as it follows the page, as a dialog's
      backdrop does, and says nothing of the drawing. */
  frame: Extent;
}

const span = (from: number[], to: number[]) => (from.length ? Math.max(...to) - Math.min(...from) + 2 * EDGE : 0);

function extentOf({ cells, parts, rects, frame }: Measure): Extent | undefined {
  const of = (anchors: Anchor[]) => anchors.flatMap((a) => rects[anchorKey(a)] ?? []);
  const boxes = of(cells);
  const inner = of(parts);
  if (boxes.length === 0 && inner.length === 0) return undefined;
  const across = [...boxes, ...inner.filter((r) => r.w < frame.width - 1)];
  const down = [...boxes, ...inner.filter((r) => r.h < frame.height - 1)];
  return {
    width: span(
      across.map((r) => r.x),
      across.map((r) => r.x + r.w),
    ),
    height: span(
      down.map((r) => r.y),
      down.map((r) => r.y + r.h),
    ),
  };
}

const differs = (a: Extent, b: Extent) => Math.abs(a.width - b.width) > 1 || Math.abs(a.height - b.height) > 1;

/** `page` names what is drawn; undefined until it is measured. */
export function useDrawingSize(page: string, measure: Measure): Extent | undefined {
  const [held, setHeld] = useState<Extent & { page: string; tries: number }>();
  const latest = useRef({ page, measure });
  latest.current = { page, measure };
  useEffect(() => {
    const now = latest.current;
    const found = extentOf(now.measure);
    if (!found) return;
    setHeld((was) => {
      if (was?.page !== now.page) return { ...found, page: now.page, tries: 1 };
      return was.tries < TRIES && differs(was, found) ? { ...found, page: was.page, tries: was.tries + 1 } : was;
    });
  }, [measure.rects]);
  return held;
}

export const fitOf = (room: Extent, drawing: Extent | undefined): number =>
  drawing ? Math.max(LEAST, Math.min(MOST, room.width / drawing.width, room.height / drawing.height)) : 1;
