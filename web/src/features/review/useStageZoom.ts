/* Review's artboard zoom: a pinch, Ctrl/⌘ + wheel or + and − zoom only the screenshots on the
   stage, from 10 % to 800 %, around the pointer; the bars and the dock keep their size. Both
   panels of a pair share the factor, so they keep one scale. A free zoom is not remembered: Fit,
   Width and 1:1 (the stored size) snap back, and another case opens at the stored size. */
import { useCallback, useLayoutEffect, useRef, useState, type CSSProperties } from 'react';
import type { KeyMap } from './useReviewKeys.js';
import { usePinch, type Point } from './usePinch.js';
import type { Size, ViewPrefs } from './useViewPrefs.js';
import { anchorOf, anchorShift, clampZoom, stepZoom, wheelZoom, type Anchor } from './zoom.js';

const STAGE = '.rv-stage';
/** Each image's box: its size on screen is the image's, without the caption row. */
const BOXES = '.rv-fig > .shot-box';

interface Zoomed {
  k: number;
  caseId: string | undefined;
}

const boxesOf = (stage: Element) => [...stage.querySelectorAll<HTMLElement>(BOXES)];

/** The factor an image is shown at now, so a pinch from Fit starts where Fit left off. */
function scaleOf(box: HTMLElement): number {
  const width = Number.parseFloat(box.parentElement?.style.getPropertyValue('--w') ?? '');
  return width > 0 ? box.getBoundingClientRect().width / width : 1;
}

function under(boxes: HTMLElement[], at: Point): HTMLElement | undefined {
  const hit = boxes.find((b) => {
    const r = b.getBoundingClientRect();
    return at.x >= r.left && at.x <= r.right && at.y >= r.top && at.y <= r.bottom;
  });
  return hit ?? boxes[0];
}

export interface StageZoom {
  /** The free zoom factor, or undefined while a preset size applies. */
  zoom: number | undefined;
  /** The screen's root: the pinch is caught anywhere in it, and zooms over the stage. */
  rootRef: (element: HTMLElement | null) => void;
  step: (dir: 1 | -1) => void;
  reset: () => void;
  /** For the root: the factor as `--zoom`, and `is-zoomed` while it applies. */
  style: CSSProperties | undefined;
  className: string;
}

/** `enabled` is false while something covers the stage (the guide, a dialog): the page still
    does not zoom, and neither does the stage. */
export function useStageZoom(caseId: string | undefined, enabled: boolean): StageZoom {
  const [root, setRoot] = useState<HTMLElement | null>(null);
  const [zoomed, setZoomed] = useState<Zoomed>();
  const live = useRef<Zoomed | undefined>(undefined);
  const pending = useRef<{ index: number; anchor: Anchor } | null>(null);
  const gesture = useRef<{ at: Point; base: number } | null>(null);
  const zoom = zoomed && zoomed.caseId === caseId ? zoomed.k : undefined;
  /** The factor of the latest event, before React has drawn it; undefined at a preset size. */
  const liveK = () => (live.current && live.current.caseId === caseId ? live.current.k : undefined);

  /** Zooms to `to(factor now)`, keeping the image point under `at` where it is. */
  const zoomAt = (at: Point, to: (k: number) => number) => {
    const stage = root?.querySelector(STAGE);
    const boxes = stage ? boxesOf(stage) : [];
    const target = under(boxes, at);
    if (!target) return;
    const now = liveK() ?? scaleOf(target);
    pending.current = { index: boxes.indexOf(target), anchor: anchorOf(at.x, at.y, target.getBoundingClientRect()) };
    live.current = { k: clampZoom(to(now)), caseId };
    setZoomed(live.current);
  };

  // Once the images have their new size, scroll so the anchored point is back under the pointer.
  useLayoutEffect(() => {
    const p = pending.current;
    pending.current = null;
    const stage = root?.querySelector<HTMLElement>(STAGE);
    const box = p && stage ? boxesOf(stage)[p.index] : undefined;
    if (!p || !stage || !box) return;
    const { dx, dy } = anchorShift(p.anchor, box.getBoundingClientRect());
    stage.scrollLeft += dx;
    stage.scrollTop += dy;
  }, [zoomed, root]);

  const onStage = (target: Element) => enabled && target.closest(STAGE) !== null;
  usePinch(root, {
    onWheel: (delta, at, target) => {
      if (onStage(target)) zoomAt(at, (k) => wheelZoom(k, delta));
    },
    onGestureStart: (at, target) => {
      const stage = root?.querySelector(STAGE);
      const box = stage && onStage(target) ? under(boxesOf(stage), at) : undefined;
      if (!box) gesture.current = null;
      else gesture.current = { at, base: liveK() ?? scaleOf(box) };
    },
    onGesture: (scale, target) => {
      const g = gesture.current;
      if (g && onStage(target)) zoomAt(g.at, () => g.base * scale);
    },
  });

  const reset = useCallback(() => {
    live.current = undefined;
    setZoomed(undefined);
  }, []);
  const step = (dir: 1 | -1) => {
    const r = root?.querySelector(STAGE)?.getBoundingClientRect();
    if (r) zoomAt({ x: r.left + r.width / 2, y: r.top + r.height / 2 }, (k) => stepZoom(k, dir));
  };
  const style = zoom === undefined ? undefined : ({ '--zoom': zoom } as CSSProperties);
  return { zoom, rootRef: setRoot, step, reset, style, className: style ? 'is-zoomed' : '' };
}

/** The view setter Review hands out: choosing a size (Fit, Width, 1:1) ends a free zoom. */
export function sizeEndsZoom(zoom: StageZoom, set: (change: Partial<ViewPrefs>) => void) {
  return (change: Partial<ViewPrefs>) => {
    if (change.size) zoom.reset();
    set(change);
  };
}

/** Review's zoom keys: 0 fits, Shift+0 is 1:1 (1 to 4 switch screens), + or = and − step. */
export function zoomKeys(zoom: StageZoom, size: (size: Size) => void): KeyMap {
  return {
    '0': () => size('fit'),
    'Shift+0': () => size('actual'),
    '+': () => zoom.step(1),
    '=': () => zoom.step(1),
    '-': () => zoom.step(-1),
  };
}
