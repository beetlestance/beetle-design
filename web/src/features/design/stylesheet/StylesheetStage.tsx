/* The stage of a Stylesheet page: the page drawn live with the design's own tokens and motions, and
   the pins of its comments over it. */
import { useEffect, useMemo, useState } from 'react';
import { PageCaption, sizeSaid } from '../../../components/PageCaption.js';
import { anchorKey, type Anchor, type Hit, type Rect } from '../../../../frame/protocol.js';
import { useSides } from '../../sides/context.js';
import { anchorsOf, FrameMarks, type Marks } from '../FrameMarks.js';
import { LiveFrame, type FrameResult } from '../LiveFrame.js';
import { drawingOf, type Design, type ScreenDef } from '../model.js';
import { liveWords, NotLoading } from '../ReviewStage.js';
import type { BoardZoom } from '../useBoardZoom.js';
import { useFit } from '../useFit.js';
import type { ReviewView } from '../useReviewView.js';
import type { ReadyWorkspace } from '../workspace.js';
import { ART, BOARD, BOARD_FILE, boardOf, useId } from './board.js';
import type { Page } from './pages.js';

type Rects = Record<string, Rect[]>;

/** How much smaller each artwork is drawn to stay in its cell, from the size it first had. */
function useZooms(page: Page) {
  const [zooms, setZooms] = useState<Record<string, number>>({});
  const anchors = useMemo(
    () => (page.id === 'artwork' ? page.items.map((_, k) => ({ file: BOARD_FILE, id: useId(k) })) : []),
    [page],
  );
  const measure = (rects: Rects) => {
    const found = anchors.flatMap((anchor): [string, number][] => {
      const at = rects[anchorKey(anchor)]?.[0];
      if (!at || at.w <= 0 || at.h <= 0 || zooms[anchor.id] !== undefined) return [];
      return [[anchor.id, Math.min(1, ART.width / at.w, ART.height / at.h)]];
    });
    if (found.length > 0) setZooms({ ...zooms, ...Object.fromEntries(found) });
  };
  return { zooms, anchors, measure };
}

export interface StageProps {
  workspace: ReadyWorkspace;
  screen: ScreenDef;
  page: Page;
  changed: ReadonlySet<string>;
  look: ReviewView['look'];
  zoom: BoardZoom;
  marks: Marks | undefined;
  /** A press places a comment. */
  pin: boolean;
  onPick: (hit: Hit | null) => void;
  onSelect: (comment: string) => void;
  onScale: (percent: number) => void;
}

/** The design with the board as one more screen. */
function drawingFor(props: StageProps, html: string) {
  const { workspace, screen, page, look, pin } = props;
  const design: Design = { ...workspace.design, html: { ...workspace.design.html, [BOARD]: html } };
  const state = { id: 'default', open: null };
  return drawingOf(design, {
    screen: { id: BOARD, title: page.title, profiles: screen.profiles, states: [state] },
    state,
    profile: look.profile.id,
    skin: look.skin.id,
    pin,
  });
}

type Framed = StageProps & { zooms: Record<string, number>; anchors: Anchor[]; measure: (rects: Rects) => void };

/** The live frame with the pins over it, `height` tall on the viewer's page. */
function Board(props: Framed & { scale: number; height: number }) {
  const { page, changed, look, marks, scale, height, zooms } = props;
  const { viewport } = look;
  const [result, setResult] = useState<FrameResult>();
  const [rects, setRects] = useState<Rects>({});
  const drawing = drawingFor(props, boardOf(page, changed, zooms));
  const failed = drawing.ok ? (result && !result.ok ? result.reason : null) : drawing.reason;
  return (
    <div
      className={failed === null ? 'dz-fw' : 'dz-fw is-failed'}
      data-w={viewport.width}
      style={{ width: viewport.width * scale, height }}
    >
      {drawing.ok && (
        <LiveFrame
          payload={drawing.payload}
          width={viewport.width}
          height={height / scale}
          scale={scale}
          title={`${page.title} page of the stylesheet, live`}
          onResult={setResult}
          anchors={[...(anchorsOf(marks) ?? []), ...props.anchors]}
          reveal={marks?.pins.find((p) => p.selected)}
          onRects={(found) => {
            setRects(found);
            props.measure(found);
          }}
          onPick={props.onPick}
        />
      )}
      {marks && (
        <FrameMarks
          {...{ marks, rects, scale }}
          onSelect={props.onSelect}
          width={viewport.width}
          height={height / scale}
        />
      )}
      {failed !== null && <NotLoading reason={failed} onRetry={undefined} />}
    </div>
  );
}

export function StylesheetStage(props: StageProps) {
  const { workspace, page, look, zoom, onScale } = props;
  const { viewport } = look;
  const { ref, room, wide } = useFit(viewport.width, viewport.height);
  const scale = zoom.scaleOf({ scale: Math.max(0.05, Math.min(1, room.width / viewport.width)), wide });
  const art = useZooms(page);
  const { both } = useSides();
  const percent = Math.round(scale * 100);
  useEffect(() => onScale(percent), [percent, onScale]);
  return (
    <div className="dz-fit" ref={ref}>
      <figure className="dz-fig" style={{ width: viewport.width * scale }}>
        <PageCaption
          what={[page.title, look.skin.label, sizeSaid(viewport.label, viewport.width)].join(' · ')}
          from={liveWords(workspace, both)}
        />
        {/* The frame fills the stage, and a long page scrolls inside it. */}
        <Board {...props} {...art} scale={scale} height={Math.max(1, room.height)} />
      </figure>
    </div>
  );
}
