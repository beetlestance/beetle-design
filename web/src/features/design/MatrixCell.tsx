/* One Matrix cell: a state in one skin and viewport. Its page is one of the grid's pooled images
   (`pool.ts`), laid over it while it is near the screen and for as long after as no other cell
   needs the slot. */
import { memo, useMemo } from 'react';
import { Link } from 'react-router-dom';
import type { Frame } from '../review/useViewPrefs.js';
import { usePooled } from './FramePool.js';
import { screenPreview } from './preview.js';
import { type Design, type ScreenDef, type StateDef } from './model.js';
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
  return useMemo(() => {
    const src = claimed && screenPreview(design, { screen, state, profile, skin, viewport });
    return src ? { src, viewport, label, screen: screen.id, skin } : undefined;
  }, [claimed, design, screen, state, profile, skin, viewport, label]);
}

function Cell(props: CellProps) {
  const { screen, profile, viewport, to, label, reference, frame, cell, pool } = props;
  const claimed = screen.profiles.includes(profile);
  const spec = useDrawing(props, claimed);
  const ref = usePooled(pool, spec);
  // What `height / reference` of the page's own width would be, so a pinch starts at that factor.
  const pageWidth = (viewport.width * reference) / viewport.height;
  return (
    <div
      ref={ref}
      className="dz-cell is-idle"
      data-w={pageWidth}
      data-cell={cell}
      style={frame ? undefined : cellSize(viewport)}
    >
      {!claimed && <span className="dz-ph">Not claimed</span>}
      {claimed && <span className="dz-ph">{spec ? 'Drawn when scrolled to' : 'Preview unavailable'}</span>}
      {claimed && <Link className="dz-open" to={to} aria-label={`Open ${label}`} />}
    </div>
  );
}

export const MatrixCell = memo(Cell);
