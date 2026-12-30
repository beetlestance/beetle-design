/* Review's artboard zoom: a pinch, Ctrl/⌘ + wheel or + and − zoom only the screenshots on the
   stage, from 10 % to 800 %, around the pointer; the bars and the dock keep their size. Both
   panels of a pair share the factor, so they keep one scale. A free zoom is not remembered: Fit,
   Width and 1:1 (the stored size) snap back, and another case opens at the stored size. */
import { useCallback, useEffect, useLayoutEffect, useRef, useState, type CSSProperties } from 'react';
import { moving } from '../../components/boardMoves.js';
import { heldBoards } from './heldBoard.js';
import type { KeyMap } from './useReviewKeys.js';
import { useMiddle } from './useMiddle.js';
import { usePinch, type Point } from './usePinch.js';
import type { Size, ViewPrefs } from './useViewPrefs.js';
import { anchorOf, clampZoom, stepZoom, wheelZoom, type Anchor } from './zoom.js';

/** What a screen's pinch zooms: the area a pinch must be over, which also scrolls, and the boards in
    it. A board's own width is `data-w`, or its figure's `--w`. */
export interface Boards {
  stage: string;
  boxes: string;
  /** False where the stage is a list read from its top, not boards held by their middle. */
  middle?: boolean;
}

/** Screenshots: each image's box, whose size on screen is the image's, without the caption row. */
const SHOTS: Boards = { stage: '.rv-stage', boxes: '.rv-fig > .shot-box' };

interface Zoomed {
  k: number;
  caseId: string | undefined;
}

/** The factor a board is shown at now, so a pinch from Fit starts where Fit left off. */
function scaleOf(box: HTMLElement): number {
  const width = Number.parseFloat(box.dataset.w ?? box.parentElement?.style.getPropertyValue('--w') ?? '');
  return width > 0 ? box.getBoundingClientRect().width / width : 1;
}

/** How far the point is from the box; 0 inside it. */
function away(box: HTMLElement, at: Point): number {
  const r = box.getBoundingClientRect();
  return Math.hypot(Math.max(r.left - at.x, 0, at.x - r.right), Math.max(r.top - at.y, 0, at.y - r.bottom));
}

/** The board under the pointer, else the nearest. One that is hit is not looked for among the
    others: a Matrix has a thousand, and this runs for each step of a wheel. */
function under(boxes: HTMLElement[], at: Point, selector: string): HTMLElement | undefined {
  const hit = document.elementFromPoint(at.x, at.y)?.closest<HTMLElement>(selector);
  if (hit && boxes.includes(hit)) return hit;
  let [nearest, least]: [HTMLElement | undefined, number] = [undefined, Infinity];
  for (const box of boxes) {
    const d = away(box, at);
    if (d < least) [nearest, least] = [box, d];
  }
  return nearest;
}

/** The middle of the room inside the stage's padding, where its boards are centred. */
function middleOf(stage: HTMLElement): Point {
  const r = stage.getBoundingClientRect();
  const s = getComputedStyle(stage);
  const [left, top] = [parseFloat(s.paddingLeft), parseFloat(s.paddingTop)];
  return {
    x: r.left + (left + stage.clientWidth - parseFloat(s.paddingRight)) / 2,
    y: r.top + (top + stage.clientHeight - parseFloat(s.paddingBottom)) / 2,
  };
}

/** The scale the first picture on the stage is drawn at, followed as it or the stage changes. */
function useShownScale(root: HTMLElement | null, { stage, boxes }: Boards): number | undefined {
  const [shown, setShown] = useState<number>();
  useEffect(() => {
    if (!root) return undefined;
    let box: HTMLElement | null = null;
    const sized = new ResizeObserver(() => box && setShown(scaleOf(box)));
    const look = () => {
      const first = root.querySelector<HTMLElement>(`${stage} ${boxes}`);
      if (first !== box) {
        sized.disconnect();
        box = first;
        if (box) sized.observe(box);
      }
      setShown(box ? scaleOf(box) : undefined);
    };
    const drawn = new MutationObserver(look);
    drawn.observe(root, { childList: true, subtree: true, attributes: true, attributeFilter: ['style'] });
    look();
    return () => {
      drawn.disconnect();
      sized.disconnect();
    };
  }, [root, stage, boxes]);
  return shown;
}

export interface StageZoom {
  /** The free zoom factor, or undefined while a preset size applies. */
  zoom: number | undefined;
  /** The scale the pictures are drawn at now, free or preset; undefined without a picture. */
  shown: number | undefined;
  /** The screen's root: the stage is looked for in it. */
  rootRef: (element: HTMLElement | null) => void;
  step: (dir: 1 | -1) => void;
  reset: () => void;
  /** For the root: the factor as `--zoom`, and `is-zoomed` while it applies. */
  style: CSSProperties | undefined;
  className: string;
}

/** `enabled` is false while something covers the stage (the guide, a dialog): the page still
    does not zoom, and neither does the stage. */
export function useStageZoom(caseId: string | undefined, enabled: boolean, boards: Boards = SHOTS): StageZoom {
  const [root, setRoot] = useState<HTMLElement | null>(null);
  const [zoomed, setZoomed] = useState<Zoomed>();
  const live = useRef<Zoomed | undefined>(undefined);
  const pending = useRef<{ index: number; anchor: Anchor; pinched: boolean } | null>(null);
  const [held] = useState(heldBoards);
  const gesture = useRef<{ at: Point; base: number } | null>(null);
  const zoom = zoomed && zoomed.caseId === caseId ? zoomed.k : undefined;
  /** The factor of the latest event, before React has drawn it; undefined at a preset size. */
  const liveK = () => (live.current && live.current.caseId === caseId ? live.current.k : undefined);
  const middle = useMiddle(root, boards.middle === false ? undefined : boards.stage, caseId);

  const stageNow = () => root?.ownerDocument.querySelector<HTMLElement>(boards.stage) ?? null;
  const boxesNow = () => [...(stageNow()?.querySelectorAll<HTMLElement>(boards.boxes) ?? [])];

  /** Zooms to `to(factor now)`, keeping the image point under `at` where it is. */
  const zoomAt = (at: Point, to: (k: number) => number, pinched = true) => {
    const boxes = boxesNow();
    const target = under(boxes, at, boards.boxes);
    if (!target) return;
    const now = liveK() ?? scaleOf(target);
    const anchor = anchorOf(at.x, at.y, target.getBoundingClientRect());
    pending.current = { index: boxes.indexOf(target), anchor, pinched };
    live.current = { k: clampZoom(to(now)), caseId };
    setZoomed(live.current);
  };

  // Once the images have their new size, scroll so the anchored point is back under the pointer.
  useLayoutEffect(() => {
    const p = pending.current;
    pending.current = null;
    const stage = root?.ownerDocument.querySelector<HTMLElement>(boards.stage);
    const box = p ? stage?.querySelectorAll<HTMLElement>(boards.boxes)[p.index] : undefined;
    if (!p || !stage || !box) return;
    held.put(stage, box, p);
  }, [zoomed, root, boards, held]);
  // Another page is not held where the one before was.
  useLayoutEffect(() => held.drop, [caseId, held]);

  // A panel or dialog drawn inside the stage is not the stage.
  const onStage = (target: Element) =>
    enabled && target.closest(boards.stage) !== null && target.closest('aside, dialog, [role="dialog"]') === null;
  usePinch({
    onWheel: (delta, at, target) => {
      if (!onStage(target)) return;
      middle.release();
      zoomAt(at, (k) => wheelZoom(k, delta));
    },
    onGestureStart: (at, target) => {
      const box = onStage(target) ? under(boxesNow(), at, boards.boxes) : undefined;
      if (!box) gesture.current = null;
      else gesture.current = { at, base: liveK() ?? scaleOf(box) };
    },
    onGesture: (scale, target) => {
      const g = gesture.current;
      if (!g || !onStage(target)) return;
      middle.release();
      zoomAt(g.at, () => g.base * scale);
    },
    onFreed: held.free,
  });

  const reset = useCallback(() => {
    live.current = undefined;
    setZoomed(undefined);
    held.drop();
    middle.again();
  }, [middle.again, held]);
  const step = (dir: 1 | -1) => {
    const stage = stageNow();
    if (stage) zoomAt(middleOf(stage), (k) => stepZoom(k, dir), false);
  };
  const style = zoom === undefined ? undefined : ({ '--zoom': zoom } as CSSProperties);
  const shown = useShownScale(root, boards);
  return { zoom, shown, rootRef: setRoot, step, reset, style, className: style ? 'is-zoomed' : '' };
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
  const larger = moving(() => zoom.step(1));
  return {
    '0': moving(() => size('fit')),
    'Shift+0': moving(() => size('actual')),
    '+': larger,
    '=': larger,
    '-': moving(() => zoom.step(-1)),
  };
}
