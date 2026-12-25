/* One Matrix cell: a state in one skin and viewport. It is drawn when it comes near the screen and
   kept for a while after (`kept.ts`), so a large design costs little more than what can be seen. */
import { memo, useEffect, useMemo } from 'react';
import { Link } from 'react-router-dom';
import type { Kept } from './kept.js';
import { useLive, useOnScreen } from './onScreen.js';
import { LiveFrame } from './LiveFrame.js';
import { drawingOf, type Design, type ScreenDef, type StateDef } from './model.js';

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
  /** The height the page is drawn at, and the tallest viewport's height, which a zoom is a share of. */
  height: number;
  reference: number;
  /** Where Review opens this cell. */
  to: string;
  label: string;
  root: Element | null;
  kept: Kept;
  onLive: (by: number) => void;
}

function Cell(props: CellProps) {
  const { design, screen, state, profile, skin, viewport, to, label, root, kept, onLive } = props;
  const { height, reference } = props;
  const { ref, seen } = useOnScreen(root);
  const claimed = screen.profiles.includes(profile);
  // A cell the profile does not claim has no frame, and takes none of the places kept.
  const live = useLive(seen && claimed, kept, `${design.versionId} ${profile}`) && claimed;
  useEffect(() => {
    if (!live) return undefined;
    onLive(1);
    return () => onLive(-1);
  }, [live, onLive]);
  const drawing = useMemo(
    () => (live ? drawingOf(design, { screen, state, profile, skin }) : undefined),
    [live, design, screen, state, profile, skin],
  );
  const style = cellSize(viewport);
  // What `height / reference` of the page's own width would be, so a pinch starts at that factor.
  const pageWidth = (viewport.width * reference) / viewport.height;
  if (!claimed)
    return (
      <div ref={ref} className="dz-cell is-idle" data-w={pageWidth} style={style}>
        <span className="dz-ph">Not claimed</span>
      </div>
    );
  return (
    <div ref={ref} className={live ? 'dz-cell' : 'dz-cell is-idle'} data-w={pageWidth} style={style}>
      {!live && <span className="dz-ph">Not rendered</span>}
      {drawing?.ok && (
        <LiveFrame
          payload={drawing.payload}
          width={viewport.width}
          height={viewport.height}
          scale={height / viewport.height}
          title={label}
          inert
          still
        />
      )}
      {drawing && !drawing.ok && <span className="dz-ph">{drawing.reason}</span>}
      <Link className="dz-open" to={to} aria-label={`Open ${label}`} />
    </div>
  );
}

/** Another cell coming to life draws the page again, not this cell. */
export const MatrixCell = memo(Cell);
