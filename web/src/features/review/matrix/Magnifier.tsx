import { useEffect, useLayoutEffect, useState, type RefObject } from 'react';
import type { ReviewModel, Shot } from '../model.js';
import type { Frame } from '../useViewPrefs.js';
import type { Cell } from './gridKeys.js';
import type { CaseRow, MatrixLayout } from './layout.js';
import { imagePoint, loupeOffset, loupeSize, placeLoupe, type Rect } from './magnify.js';
import { cellId } from './useGrid.js';
import { useLoupe, type PointerAt } from './useLoupe.js';

interface MagnifierProps {
  model: ReviewModel;
  layout: MatrixLayout;
  frame: Frame;
  gridRef: RefObject<HTMLDivElement | null>;
  active: Cell;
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
function useCellRect(gridRef: RefObject<HTMLDivElement | null>, id: string | undefined): Rect | null {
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
  const image = { width: picture.width, height: picture.height };
  const win = { width: window.innerWidth, height: window.innerHeight };
  const box = loupeSize(win);
  const at = pointer ? { x: pointer.x - rect.x, y: pointer.y - rect.y } : { x: rect.width / 2, y: 0 };
  const offset = loupeOffset(imagePoint(frame, rect, image, at), image, box);
  const place = placeLoupe(rect, box, win);
  const imageStyle = { left: offset.x, top: offset.y, width: image.width, height: image.height };
  return (
    <div className="mx-loupe" aria-hidden="true" style={{ left: place.x, top: place.y, ...box }}>
      {picture.thumbnail && <img src={picture.thumbnail} alt="" style={imageStyle} draggable={false} />}
      <img src={picture.src} alt="" style={imageStyle} draggable={false} decoding="async" />
    </div>
  );
}

/** The cell the loupe shows, if open, and the pointer when it follows the pointer. */
function useLoupeCell(gridRef: RefObject<HTMLDivElement | null>, active: Cell) {
  const { open, pointer } = useLoupe(gridRef);
  if (!open) return { id: undefined, pointer: null };
  if (open.source === 'focus') return { id: cellId(active), pointer: null };
  return { id: pointer?.id, pointer };
}

/** The magnifier: an actual-size view of one shot beside its tile. It takes no pointer events
    and covers no tile being read; a polite status line names what it shows. */
export function Magnifier({ model, layout, frame, gridRef, active }: MagnifierProps) {
  const { id, pointer } = useLoupeCell(gridRef, active);
  const target = id ? shotAt(layout, id) : undefined;
  const rect = useCellRect(gridRef, target ? id : undefined);
  return (
    <>
      <p className="sr-only" role="status">
        {target ? `Magnifier: ${target.label}` : ''}
      </p>
      {target && rect && <Loupe model={model} shot={target.shot} frame={frame} rect={rect} pointer={pointer} />}
    </>
  );
}
