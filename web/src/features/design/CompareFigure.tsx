/* One side of a live comparison: a design's page with the selected element outlined, and the
   figure Compare stands it in. */
import { useEffect, useEffectEvent, useState, type ReactNode } from 'react';
import type { Anchor, Measured, Rect } from '../../../frame/protocol.js';
import { Message } from '../../components/Message.js';
import { FrameMarks } from './FrameMarks.js';
import { LiveFrame, type FrameResult } from './LiveFrame.js';
import { drawingOf, type Design, type Drawing, type Look } from './model.js';

/** Why a side has no page: a screen the version lacks is said in the page's place. */
function Failed({ reason, absent }: { reason: string | null; absent: boolean }) {
  if (!absent)
    return (
      <p className="dz-failnote" role="alert">
        {reason}
      </p>
    );
  return (
    <div className="dz-failed stage-note">
      <Message small title={reason} />
    </div>
  );
}

export interface ComparedSide {
  design: Design;
  look: Look | undefined;
  anchor?: Anchor | undefined;
  /** Names what is compared; it comes back with how the page is drawn, undefined when it cannot be. */
  combo?: string | undefined;
  onLook?: ((elements: Measured[] | undefined, combo: string) => void) | undefined;
}

type Viewport = Design['file']['viewports'][number];

const failureOf = (drawing: Drawing, result: FrameResult | undefined) =>
  !drawing.ok ? drawing.reason : result && !result.ok ? result.reason : undefined;

/** The live page, its outline, and why there is none. `inert`: deaf to the pointer and out of the
    tab order, for a page laid over another. */
export function ComparedPage(
  props: ComparedSide & { viewport: Viewport; scale: number; title: string; inert?: boolean },
) {
  const { design, look, viewport, scale, anchor, combo = '', onLook, title, inert = false } = props;
  const [result, setResult] = useState<FrameResult>();
  const [rects, setRects] = useState<Record<string, Rect[]>>({});
  const drawing = look ? drawingOf(design, look) : { ok: false as const, reason: 'This screen is not in this version' };
  const failed = failureOf(drawing, result);
  const broken = useEffectEvent(() => onLook?.(undefined, combo));
  useEffect(() => {
    if (failed !== undefined) broken();
  }, [failed, combo]);
  const boxes = anchor ? [anchor] : [];
  return (
    <>
      {drawing.ok && (
        <LiveFrame
          payload={drawing.payload}
          width={viewport.width}
          height={viewport.height}
          scale={scale}
          title={title}
          still
          inert={inert}
          onResult={setResult}
          anchors={boxes}
          onRects={setRects}
          onMeasured={onLook}
          look={combo}
        />
      )}
      {drawing.ok && (
        <FrameMarks
          marks={{ pins: [], draft: undefined, boxes }}
          rects={rects}
          scale={scale}
          width={viewport.width}
          height={viewport.height}
        />
      )}
      {failed !== undefined && <Failed reason={failed} absent={!look} />}
    </>
  );
}

export function CompareFigure(
  props: ComparedSide & {
    label: string;
    /** The page's name for who cannot see it: the version, the screen and the state. */
    title: string;
    note: ReactNode;
    viewport: Viewport;
    scale: number;
  },
) {
  const { label, title, note, ...page } = props;
  const { look, viewport, scale } = page;
  const size = { width: viewport.width * scale, height: viewport.height * scale };
  return (
    <figure className="dz-fig" style={{ width: size.width }}>
      <figcaption>
        <span className="dz-cap">{label}</span>
        <span className="dz-live">{note}</span>
      </figcaption>
      <div className={look ? 'dz-fw' : 'dz-fw is-failed'} data-w={viewport.width} style={size}>
        <ComparedPage {...page} title={`${title}, live design`} />
      </div>
    </figure>
  );
}
