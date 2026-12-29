import { useEffect, useLayoutEffect, useState, type RefObject } from 'react';
import { cssSize, type ReviewModel, type Shot } from '../model.js';
import type { Frame } from '../useViewPrefs.js';
import type { Cell } from './gridKeys.js';
import type { CaseRow, MatrixLayout } from './layout.js';
import { imagePoint, loupeOffset, loupeRoom, loupeSize, placeLoupe, type Rect } from './magnify.js';
import { cellId } from './useGrid.js';
import type { LoupeState, PointerAt } from './useLoupe.js';

interface MagnifierProps {
  model: ReviewModel;
  layout: MatrixLayout;
  frame: Frame;
  gridRef: RefObject<HTMLDivElement | null>;
  active: Cell;
  /** The magnifier's state, owned by the screen so the toolbar can turn it on. */
  loupe: { open: LoupeState | null; pointer: PointerAt | null };
}

/** The shot at a cell id (`row:col`), and the words a screen reader hears for it. */
function shotAt(layout: MatrixLayout, id: string): { shot: Shot; label: string } | undefined {
  const [r, c] = id.split(':').map(Number);
  const row = layout.rows[layout.caseRows[r ?? -1] ?? -1] as CaseRow | undefined;
  const col = layout.columns[c ?? -1];
  const shot = row?.kind === 'case' && col ? layout.shotAt(row, col) : undefined;
  if (!row || !col || !shot) return undefined;
  return { shot, label: [row.item.title, row.variant, col.skin.label, col.viewport.label].filter(Boolean).join(', ') };
}

const sameRect = (a: Rect | null, b: Rect | null) =>
  a === b || (!!a && !!b && a.x === b.x && a.y === b.y && a.width === b.width && a.height === b.height);

/** The tile's place on screen, measured after each render and on scroll. */
export function useCellRect(gridRef: RefObject<HTMLElement | null>, id: string | undefined): Rect | null {
  const [rect, setRect] = useState<Rect | null>(null);
  const [tick, setTick] = useState(0);
  useEffect(() => {
    const el = gridRef.current;
    if (!el || !id) return;
    const onScroll = () => setTick((t) => t + 1);
    el.addEventListener('scroll', onScroll, { passive: true });
    return () => el.removeEventListener('scroll', onScroll);
  }, [gridRef, id]);
  useLayoutEffect(() => {
    const cell = id ? gridRef.current?.querySelector(`[data-cell="${id}"]`) : null;
    const r = cell?.getBoundingClientRect();
    const next = r ? { x: r.left, y: r.top, width: r.width, height: r.height } : null;
    setRect((old) => (sameRect(old, next) ? old : next));
  });
  void tick;
  return rect;
}

function Loupe(props: { model: ReviewModel; shot: Shot; frame: Frame; rect: Rect; pointer: PointerAt | null }) {
  const { model, shot, frame, rect, pointer } = props;
  const picture = model.picture(shot);
  // Actual size is the picture's size in CSS pixels.
  const image = cssSize(picture);
  const win = { width: window.innerWidth, height: window.innerHeight };
  const box = loupeSize(win);
  const at = pointer ? { x: pointer.x - rect.x, y: pointer.y - rect.y } : { x: rect.width / 2, y: 0 };
  const offset = loupeOffset(imagePoint(frame, rect, image, at), image, loupeRoom(box));
  const place = placeLoupe(rect, box, win);
  const imageStyle = { left: offset.x, top: offset.y, width: image.width, height: image.height };
  return (
    <div className="mx-loupe" aria-hidden="true" style={{ left: place.x, top: place.y, ...box }}>
      {picture.thumbnail && <img src={picture.thumbnail} alt="" style={imageStyle} draggable={false} />}
      <img src={picture.src} alt="" style={imageStyle} draggable={false} decoding="async" />
    </div>
  );
}

/** The cell the loupe shows, if open, and the pointer when it follows the pointer. Turned on
    from the toolbar, it shows the focused cell until the pointer is over the grid. */
function loupeCell({ open, pointer }: MagnifierProps['loupe'], active: Cell) {
  if (!open) return { id: undefined, pointer: null };
  if (open.source === 'focus' || (!pointer && open.hold === 'button')) return { id: cellId(active), pointer: null };
  return { id: pointer?.id, pointer };
}

/** The magnifier: an actual-size view of one shot beside its tile. It takes no pointer events
    and covers no tile being read; a polite status line names what it shows. */
export function Magnifier({ model, layout, frame, gridRef, active, loupe }: MagnifierProps) {
  const { id, pointer } = loupeCell(loupe, active);
  const target = id ? shotAt(layout, id) : undefined;
  const rect = useCellRect(gridRef, target ? id : undefined);
  return (
    <>
      <p className="sr-only" role="status">
        {target ? `Magnifier: ${target.label}` : ''}
      </p>
      {target && rect && !model.revision.cleared && (
        <Loupe model={model} shot={target.shot} frame={frame} rect={rect} pointer={pointer} />
      )}
    </>
  );
}
