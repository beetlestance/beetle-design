/* One Matrix cell: a state in one skin and viewport. It is drawn when it comes near the screen and
   kept for a while after (`kept.ts`), so a large design costs little more than what can be seen. */
import { memo, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import type { Kept } from './kept.js';
import { LiveFrame } from './LiveFrame.js';
import { drawingOf, type Design, type ScreenDef, type StateDef } from './model.js';

export const CELL_HEIGHT = 150;

type Viewport = Design['file']['viewports'][number];

export const cellWidth = (v: Viewport) => (v.width * CELL_HEIGHT) / v.height;

/** Cells this near above or below the screen are drawn before they are scrolled to. */
const NEAR = '240px 0px';

function useOnScreen(root: Element | null) {
  const [element, setElement] = useState<Element | null>(null);
  const [seen, setSeen] = useState(false);
  useEffect(() => {
    if (!element || !root) return undefined;
    const observer = new IntersectionObserver(([entry]) => setSeen(Boolean(entry?.isIntersecting)), {
      root,
      rootMargin: NEAR,
    });
    observer.observe(element);
    return () => observer.disconnect();
  }, [element, root]);
  return { ref: setElement, seen };
}

/** Whether the cell is drawn: while on or near the screen, and after that until others take its place.
    Kept for one `look` only: a cell away from the screen is not drawn again when that changes, and
    not at once for all of them when the earlier look returns. */
function useLive(seen: boolean, kept: Kept, look: string) {
  const [cell] = useState(() => ({}));
  const [drawn, setDrawn] = useState<string>();
  if (!seen && drawn !== undefined && drawn !== look) setDrawn(undefined);
  useEffect(() => {
    if (!seen) return undefined;
    kept.back(cell);
    setDrawn(look);
    return () => kept.leave(cell, () => setDrawn(undefined));
  }, [seen, kept, cell, look]);
  useEffect(() => () => kept.back(cell), [kept, cell]);
  return seen || drawn === look;
}

export interface CellProps {
  design: Design;
  screen: ScreenDef;
  state: StateDef;
  profile: string;
  skin: string;
  viewport: Viewport;
  /** Where Review opens this cell. */
  to: string;
  label: string;
  root: Element | null;
  kept: Kept;
  onLive: (by: number) => void;
}

function Cell(props: CellProps) {
  const { design, screen, state, profile, skin, viewport, to, label, root, kept, onLive } = props;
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
  const width = cellWidth(viewport);
  const style = { width, height: CELL_HEIGHT };
  if (!claimed)
    return (
      <div ref={ref} className="dz-cell is-idle" style={style}>
        <span className="dz-ph">Not claimed</span>
      </div>
    );
  return (
    <div ref={ref} className={live ? 'dz-cell' : 'dz-cell is-idle'} style={style}>
      {!live && <span className="dz-ph">Not rendered</span>}
      {drawing?.ok && (
        <LiveFrame
          payload={drawing.payload}
          width={viewport.width}
          height={viewport.height}
          scale={CELL_HEIGHT / viewport.height}
          title={label}
          inert
        />
      )}
      {drawing && !drawing.ok && <span className="dz-ph">{drawing.reason}</span>}
      <Link className="dz-open" to={to} aria-label={`Open ${label}`} />
    </div>
  );
}

/** Another cell coming to life draws the page again, not this cell. */
export const MatrixCell = memo(Cell);
