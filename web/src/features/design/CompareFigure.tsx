/* One side of Compare: a version's page, live, with the selected element outlined. */
import { useEffect, useEffectEvent, useState } from 'react';
import type { Anchor, Measured, Rect } from '../../../frame/protocol.js';
import { Message } from '../../components/Message.js';
import { FrameMarks } from './FrameMarks.js';
import { LiveFrame, type FrameResult } from './LiveFrame.js';
import { drawingOf, type Design, type Look } from './model.js';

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

export function CompareFigure(props: {
  label: string;
  note: string | undefined;
  design: Design;
  look: Look | undefined;
  viewport: Design['file']['viewports'][number];
  scale: number;
  anchor: Anchor | undefined;
  /** Names what is compared; it comes back with how the page is drawn, undefined when it cannot be. */
  combo: string;
  onLook: (elements: Measured[] | undefined, combo: string) => void;
}) {
  const { label, note, design, look, viewport, scale, anchor, combo, onLook } = props;
  const [result, setResult] = useState<FrameResult>();
  const [rects, setRects] = useState<Record<string, Rect[]>>({});
  const drawing = look ? drawingOf(design, look) : { ok: false as const, reason: 'This screen is not in this version' };
  const failed = !drawing.ok ? drawing.reason : result && !result.ok ? result.reason : undefined;
  const broken = useEffectEvent(() => onLook(undefined, combo));
  useEffect(() => {
    if (failed !== undefined) broken();
  }, [failed, combo]);
  const size = { width: viewport.width * scale, height: viewport.height * scale };
  const boxes = anchor ? [anchor] : [];
  return (
    <figure className="dz-fig" style={{ width: size.width }}>
      <figcaption>
        <span className="dz-cap">{label}</span>
        <span className="dz-live">{note}</span>
      </figcaption>
      <div className={look ? 'dz-fw' : 'dz-fw is-failed'} data-w={viewport.width} style={size}>
        {drawing.ok && (
          <LiveFrame
            payload={drawing.payload}
            width={viewport.width}
            height={viewport.height}
            scale={scale}
            title={`${label}, live design`}
            still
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
      </div>
    </figure>
  );
}
