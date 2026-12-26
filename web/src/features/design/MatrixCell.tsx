/* One Matrix cell: a state in one skin and viewport. Its page is one of the grid's pooled frames
   (`pool.ts`), laid over it while it is near the screen and for as long after as no other cell
   needs the frame. */
import { memo, useMemo } from 'react';
import { Link } from 'react-router-dom';
import type { Frame } from '../review/useViewPrefs.js';
import { usePooled } from './FramePool.js';
import { drawingOf, type Design, type ScreenDef, type StateDef } from './model.js';
import type { FramePoolStore } from './pool.js';

export const CELL_HEIGHT = 150;

type Viewport = Design['file']['viewports'][number];

/** A cell's size: as tall as the Matrix says (`--cell-h`), and as wide as its viewport makes it. */
export const cellWidth = (v: Viewport) => `calc(var(--cell-h, ${CELL_HEIGHT}px) * ${v.width / v.height})`;
export const cellSize = (v: Viewport) => ({ width: cellWidth(v), height: `var(--cell-h, ${CELL_HEIGHT}px)` });

export interface CellProps {
  design: Design;
  screen: ScreenDef;
  state: StateDef;
  profile: string;
  skin: string;
  viewport: Viewport;
  /** The tallest viewport's height, which a zoom is a share of. */
  reference: number;
  /** Where Review opens this cell. */
  to: string;
  label: string;
  pool: FramePoolStore;
  /** At Fit, how a page stands in its cell; undefined once zoomed. */
  frame?: Frame | undefined;
  /** The cell's id, for the magnifier. */
  cell: string;
}

/** What the cell has drawn, or why it cannot be; nothing for a state the profile does not claim. */
function useDrawing(props: CellProps, claimed: boolean) {
  const { design, screen, state, profile, skin, viewport, label } = props;
  const drawing = useMemo(
    () => (claimed ? drawingOf(design, { screen, state, profile, skin }) : undefined),
    [claimed, design, screen, state, profile, skin],
  );
  const spec = useMemo(
    () =>
      drawing?.ok
        ? // A cell's page is asked nothing: what its state hides need not be built (frame/prune.ts).
          { payload: { ...drawing.payload, glance: true }, viewport, label, screen: screen.id, skin }
        : undefined,
    [drawing, viewport, label, screen.id, skin],
  );
  return { spec, failed: drawing && !drawing.ok ? drawing.reason : undefined };
}

function Cell(props: CellProps) {
  const { screen, profile, viewport, to, label, reference, frame, cell, pool } = props;
  const claimed = screen.profiles.includes(profile);
  const { spec, failed } = useDrawing(props, claimed);
  const ref = usePooled(pool, spec);
  // What `height / reference` of the page's own width would be, so a pinch starts at that factor.
  const pageWidth = (viewport.width * reference) / viewport.height;
  return (
    <div
      ref={ref}
      className={failed ? 'dz-cell' : 'dz-cell is-idle'}
      data-w={pageWidth}
      data-cell={cell}
      style={frame ? undefined : cellSize(viewport)}
    >
      {!claimed && <span className="dz-ph">Not claimed</span>}
      {claimed && <span className="dz-ph">{failed ?? 'Drawn when scrolled to'}</span>}
      {claimed && <Link className="dz-open" to={to} aria-label={`Open ${label}`} />}
    </div>
  );
}

export const MatrixCell = memo(Cell);
