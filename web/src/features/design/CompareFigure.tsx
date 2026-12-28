/* One side of a live comparison: a design's page with the selected element outlined, and the
   figure Compare stands it in. */
import { useEffect, useEffectEvent, useState, type ReactNode } from 'react';
import type { Anchor, Hit, Measured, Rect } from '../../../frame/protocol.js';
import { anchorKey } from '../../../frame/protocol.js';
import { Message } from '../../components/Message.js';
import { anchorsOf, FrameMarks, type Marks } from './FrameMarks.js';
import { LiveFrame, type FrameResult } from './LiveFrame.js';
import { drawingOf, type Design, type Drawing, type Look } from './model.js';
import { useReveal } from './SheetHeads.js';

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

/** After's comments: their pins, and a press that starts one. */
export interface Taking {
  /** A press names the element under it. */
  pin: boolean;
  marks: Marks | undefined;
  onPick: (hit: Hit | null) => void;
  onSelect: (comment: string) => void;
  /** Asks for the elements a comment can name, while one is being written. */
  onElements: ((anchors: Anchor[]) => void) | undefined;
}

export interface ComparedSide {
  design: Design;
  look: Look | undefined;
  anchor?: Anchor | undefined;
  /** Names what is compared; it comes back with how the page is drawn, undefined when it cannot be. */
  combo?: string | undefined;
  onLook?: ((elements: Measured[] | undefined, combo: string) => void) | undefined;
  /** Undefined where the page is only looked at. */
  taking?: Taking | undefined;
}

type Viewport = Design['file']['viewports'][number];

const failureOf = (drawing: Drawing, result: FrameResult | undefined) =>
  !drawing.ok ? drawing.reason : result && !result.ok ? result.reason : undefined;

const drawnOf = ({ design, look, taking }: ComparedSide): Drawing =>
  look
    ? drawingOf(design, { ...look, pin: taking?.pin ?? false })
    : { ok: false, reason: 'This screen is not in this version' };

/** The chosen change's outline, with the comments' pins where the page takes them. */
const marksOf = ({ anchor, taking }: ComparedSide): Marks => {
  const { boxes, ...marks } = taking?.marks ?? { pins: [], draft: undefined, boxes: [] };
  return { ...marks, boxes: anchor ? [...boxes, anchor] : boxes };
};

/** Brings a comment chosen in the list into view, where After is below or beside what shows. */
function useChosenComment({ pins }: Marks, rects: Record<string, Rect[]>) {
  const chosen = pins.find((p) => p.selected);
  return useReveal(chosen?.comment, chosen !== undefined && !!rects[anchorKey(chosen)]?.length);
}

/** The live page, its outline, and why there is none. `inert`: deaf to the pointer and out of the
    tab order, for a page laid over another. */
export function ComparedPage(
  props: ComparedSide & { viewport: Viewport; scale: number; title: string; inert?: boolean },
) {
  const { look, viewport, scale, combo = '', onLook, title, inert = false, taking } = props;
  const [result, setResult] = useState<FrameResult>();
  const [rects, setRects] = useState<Record<string, Rect[]>>({});
  const drawing = drawnOf(props);
  const failed = failureOf(drawing, result);
  const broken = useEffectEvent(() => onLook?.(undefined, combo));
  useEffect(() => {
    if (failed !== undefined) broken();
  }, [failed, combo]);
  const marks = marksOf(props);
  const over = useChosenComment(marks, rects);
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
          awaited
          onResult={setResult}
          anchors={anchorsOf(marks)}
          onRects={setRects}
          onMeasured={onLook}
          onPick={taking?.onPick}
          onElements={taking?.onElements}
          look={combo}
        />
      )}
      {drawing.ok && (
        <div ref={over}>
          <FrameMarks
            {...{ marks, rects, scale }}
            onSelect={taking?.onSelect}
            width={viewport.width}
            height={viewport.height}
          />
        </div>
      )}
      {failed !== undefined && <Failed reason={failed} absent={!look} />}
    </>
  );
}

export function CompareFigure(
  props: ComparedSide & {
    /** Which of the two it is, for its moves as the layout changes. */
    board?: string;
    label: string;
    /** The page's name for who cannot see it: the version, the screen and the state. */
    title: string;
    note: ReactNode;
    viewport: Viewport;
    scale: number;
  },
) {
  const { board, label, title, note, ...page } = props;
  const { look, viewport, scale } = page;
  const size = { width: viewport.width * scale, height: viewport.height * scale };
  return (
    <figure className="dz-fig" style={{ width: size.width }}>
      <figcaption>
        <span className="dz-cap">{label}</span>
        <span className="dz-live">{note}</span>
      </figcaption>
      <div className={look ? 'dz-fw' : 'dz-fw is-failed'} data-board={board} data-w={viewport.width} style={size}>
        <ComparedPage {...page} title={`${title}, live design`} />
      </div>
    </figure>
  );
}
