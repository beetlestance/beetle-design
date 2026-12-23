/* One Matrix cell: a state in one skin and viewport. It is live only while on screen, so a large
   design costs no more than what can be seen. */
import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { LiveFrame } from './LiveFrame.js';
import { drawingOf, type Design, type Look } from './model.js';

export const CELL_HEIGHT = 150;

type Viewport = Design['file']['viewports'][number];

export const cellWidth = (v: Viewport) => (v.width * CELL_HEIGHT) / v.height;

function useOnScreen(root: Element | null) {
  const [element, setElement] = useState<Element | null>(null);
  const [seen, setSeen] = useState(false);
  useEffect(() => {
    if (!element || !root) return undefined;
    const observer = new IntersectionObserver(([entry]) => setSeen(Boolean(entry?.isIntersecting)), { root });
    observer.observe(element);
    return () => observer.disconnect();
  }, [element, root]);
  return { ref: setElement, seen };
}

export interface CellProps {
  design: Design;
  look: Look;
  viewport: Viewport;
  /** Where Review opens this cell. */
  to: string;
  label: string;
  root: Element | null;
  onLive: (by: number) => void;
}

export function MatrixCell({ design, look, viewport, to, label, root, onLive }: CellProps) {
  const { ref, seen } = useOnScreen(root);
  const claimed = look.screen.profiles.includes(look.profile);
  const live = seen && claimed;
  useEffect(() => {
    if (!live) return undefined;
    onLive(1);
    return () => onLive(-1);
  }, [live, onLive]);
  const width = cellWidth(viewport);
  const style = { width, height: CELL_HEIGHT };
  if (!claimed)
    return (
      <div ref={ref} className="dz-cell is-idle" style={style}>
        <span className="dz-ph">Not claimed</span>
      </div>
    );
  const drawing = live ? drawingOf(design, look) : undefined;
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
