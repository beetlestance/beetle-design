/* One Matrix cell: a state in one skin and viewport. It is drawn when it comes near the screen and
   kept for a while after (`kept.ts`), so a large design costs little more than what can be seen. */
import { memo, useCallback, useEffect, useMemo } from 'react';
import { Link } from 'react-router-dom';
import type { Kept } from './kept.js';
import { useLive, useOnScreen } from './onScreen.js';
import { LiveFrame } from './LiveFrame.js';
import type { Frame } from '../review/useViewPrefs.js';
import { placeIn, useCellBox } from './matrixSize.js';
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
  /** At Fit, how a page stands in its cell; undefined once zoomed. */
  frame?: Frame | undefined;
  /** The cell's id, for the magnifier. */
  cell: string;
}

/** Whether the cell is near the screen and its page drawn, counted while it is. */
function useDrawn(props: CellProps, claimed: boolean) {
  const { design, profile, root, kept, onLive } = props;
  const { ref, seen } = useOnScreen(root);
  // A cell the profile does not claim has no frame, and takes none of the places kept.
  const live = useLive(seen && claimed, kept, `${design.versionId} ${profile}`) && claimed;
  useEffect(() => {
    if (!live) return undefined;
    onLive(1);
    return () => onLive(-1);
  }, [live, onLive]);
  return { ref, live };
}

function Page(props: CellProps & { box: { width: number; height: number } }) {
  const { design, screen, state, profile, skin, viewport, label, height, frame, box } = props;
  const drawing = useMemo(
    () => drawingOf(design, { screen, state, profile, skin }),
    [design, screen, state, profile, skin],
  );
  if (!drawing.ok) return <span className="dz-ph">{drawing.reason}</span>;
  const place = frame ? placeIn(box, viewport, frame) : { scale: height / viewport.height, left: 0 };
  if (!place.scale) return null;
  return (
    <div className="dz-cell-page" style={{ left: place.left }}>
      <LiveFrame
        payload={drawing.payload}
        width={viewport.width}
        height={viewport.height}
        scale={place.scale}
        title={label}
        inert
        still
      />
    </div>
  );
}

function Cell(props: CellProps) {
  const { screen, profile, viewport, to, label, reference, frame, cell } = props;
  const claimed = screen.profiles.includes(profile);
  const { ref, live } = useDrawn(props, claimed);
  const size = useCellBox(frame !== undefined);
  const both = useCallback(
    (element: HTMLElement | null) => {
      ref(element);
      size.ref(element);
    },
    [ref, size.ref],
  );
  // What `height / reference` of the page's own width would be, so a pinch starts at that factor.
  const pageWidth = (viewport.width * reference) / viewport.height;
  return (
    <div
      ref={both}
      className={live ? 'dz-cell' : 'dz-cell is-idle'}
      data-w={pageWidth}
      data-cell={cell}
      style={frame ? undefined : cellSize(viewport)}
    >
      {!claimed && <span className="dz-ph">Not claimed</span>}
      {claimed && !live && <span className="dz-ph">Drawn when scrolled to</span>}
      {live && <Page {...props} box={size.box} />}
      {claimed && <Link className="dz-open" to={to} aria-label={`Open ${label}`} />}
    </div>
  );
}

/** Another cell coming to life draws the page again, not this cell. */
export const MatrixCell = memo(Cell);
