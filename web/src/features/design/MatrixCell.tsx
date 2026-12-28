/* The row window owns the cells; only visible images get a source. */
import { memo, useCallback, useState } from 'react';
import { arrived } from '../../components/pictures.js';
import type { MatrixImages } from './matrixImages.js';
import { Link } from 'react-router-dom';
import type { Frame } from '../review/useViewPrefs.js';
import { screenPreview } from './preview.js';
import { plural } from './findings.js';
import { type Design, type ScreenDef, type StateDef } from './model.js';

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
  images: MatrixImages;
  /** At Fit, how a page stands in its cell; undefined once zoomed. */
  frame?: Frame | undefined;
  /** The cell's id, for the magnifier. */
  cell: string;
  /** What the checks found on this page. */
  findings?: number | undefined;
}

function Cell(props: CellProps) {
  const { screen, profile, viewport, to, label, reference, frame, cell, images, findings = 0 } = props;
  const src = screen.profiles.includes(profile) ? screenPreview(props.design, props) : undefined;
  const [failed, setFailed] = useState<string>();
  const ref = useCallback(
    (image: HTMLImageElement | null) => {
      if (image && src) return images.watch(image, { src, viewport, frame });
    },
    [images, src, viewport, frame],
  );
  // What `height / reference` of the page's own width would be, so a pinch starts at that factor.
  const pageWidth = (viewport.width * reference) / viewport.height;
  return (
    <div className="dz-cell is-idle" data-w={pageWidth} data-cell={cell} style={frame ? undefined : cellSize(viewport)}>
      {src ? (
        <>
          {failed === src ? <span className="dz-ph">No picture</span> : <span className="dz-wait" />}
          {failed !== src && (
            <img
              key={src}
              ref={ref}
              alt=""
              className="dz-cell-page"
              style={{ objectFit: frame === 'crop' ? 'cover' : 'contain' }}
              onLoad={(event) => {
                arrived(event);
                images.finished();
              }}
              onError={() => {
                setFailed(src);
                images.finished();
              }}
            />
          )}
          {findings > 0 && (
            <span className="mx-marks" aria-hidden="true">
              <span className="mx-mark is-fail">{findings}</span>
            </span>
          )}
          <Link
            className="dz-open"
            to={to}
            aria-label={findings > 0 ? `Open ${label}: ${plural(findings, 'finding')}` : `Open ${label}`}
          />
        </>
      ) : (
        <span className="dz-ph">Not claimed</span>
      )}
    </div>
  );
}

export const MatrixCell = memo(Cell);
