import { MarkedPreview } from './MarkedPreview.js';
import { sized } from './preview.js';
/* A problem's picture on the design: the page drawn live but still, scaled into the panel, with the
   part marked. */
import { useState, type ReactNode } from 'react';
import { anchorKey, type Anchor, type Rect, type Revealed } from '../../../frame/protocol.js';
import { outlineOf, placedAt } from './outline.js';
import { NoPicture } from '../checks/Detail.js';
import { LiveFrame, type FrameResult } from './LiveFrame.js';
import type { Design, Drawing } from './model.js';

const TALLEST = 420;

export interface Picture {
  drawing: Drawing;

  viewport: Design['file']['viewports'][number];
  /** The part to mark; `row` is its copy in a list. */
  anchor: Anchor | undefined;
  row?: number | undefined;
  title: string;
  /** More parts to ask the page for, and what is drawn over it in place of the one mark. */
  anchors?: Anchor[] | undefined;
  over?: ((rects: Record<string, Rect[]>, scale: number) => ReactNode) | undefined;
}

/** Says a picture is on its way until `there` (components/Keep.tsx waits for it). */
const until = (there: boolean) => (there ? undefined : true);

function useWidth() {
  const [width, setWidth] = useState(0);
  const measure = (element: HTMLDivElement | null) => {
    if (!element) return undefined;
    const observer = new ResizeObserver(() => setWidth(element.clientWidth));
    observer.observe(element);
    return () => observer.disconnect();
  };
  return [width, measure] as const;
}

/** The row's copy of the part where the finding names one, else every copy. */
function Marks({ rects, row, scale }: { rects: Rect[]; row: number | undefined; scale: number }) {
  const copy = row === undefined ? undefined : rects[row];
  return (copy ? [copy] : rects).map((r, i) => {
    const seen = outlineOf(r);
    return seen && <span key={i} className="ck-mark" aria-hidden="true" style={placedAt(seen, scale)} />;
  });
}

const failureOf = (drawing: Drawing, result: FrameResult | undefined) => {
  if (!drawing.ok) return drawing.reason;
  return result && !result.ok ? result.reason : undefined;
};

export function LivePicture({ drawing, viewport, anchor, row, title, anchors, over }: Picture) {
  const [width, measure] = useWidth();
  const [rects, setRects] = useState<Record<string, Rect[]>>({});
  const [result, setResult] = useState<FrameResult>();
  const failed = failureOf(drawing, result);
  if (failed !== undefined) return <NoPicture>There is no picture: the page does not load. {failed}</NoPicture>;
  const scale = Math.min(width / viewport.width, TALLEST / viewport.height);
  return (
    <div ref={measure} className="ck-shot" data-pending={until(result !== undefined)}>
      {drawing.ok && width > 0 && (
        <div className="ck-frame" style={{ width: viewport.width * scale, height: viewport.height * scale }}>
          <LiveFrame
            payload={drawing.payload}
            width={viewport.width}
            height={viewport.height}
            scale={scale}
            title={title}
            inert
            still
            anchors={anchors ?? (anchor && [anchor])}
            reveal={anchor && { ...anchor, row }}
            onRects={setRects}
            onResult={setResult}
          />
          {over ? (
            over(rects, scale)
          ) : (
            <Marks rects={(anchor && rects[anchorKey(anchor)]) || []} row={row} scale={scale} />
          )}
        </div>
      )}
    </div>
  );
}

export function SavedPicture({
  preview,
  viewport,
  anchor,
  title,
}: Omit<Picture, 'drawing' | 'anchor' | 'row' | 'anchors' | 'over'> & {
  anchor: Revealed | undefined;
  preview: string | undefined;
}) {
  const [width, measure] = useWidth();
  const [failed, setFailed] = useState(false);
  if (!preview || failed) return <NoPicture>Preview unavailable</NoPicture>;
  const scale = Math.min(width / viewport.width, TALLEST / viewport.height);
  const w = viewport.width * scale;
  return (
    <div ref={measure} className="ck-shot" data-pending={until(width > 0)}>
      {width > 0 && (
        <div className="ck-frame" style={{ width: w, height: viewport.height * scale }}>
          {anchor ? (
            <MarkedPreview path={preview} anchor={anchor} row={anchor.row} width={w} title={title} mark="ck-mark" />
          ) : (
            <img
              src={sized(preview, w, viewport.width)}
              alt={title}
              width={w}
              height={viewport.height * scale}
              onError={() => setFailed(true)}
            />
          )}
        </div>
      )}
    </div>
  );
}
