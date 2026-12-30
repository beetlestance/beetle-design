/* The stage of a Stylesheet page: the page drawn live with the design's own tokens and motions, and
   the pins of its comments over it. */
import { useEffect, useMemo, useState } from 'react';
import { PageCaption } from '../../../components/PageCaption.js';
import { anchorKey, type Anchor, type Hit, type Rect } from '../../../../frame/protocol.js';
import { anchorsOf, FrameMarks, type Marks } from '../FrameMarks.js';
import { InspectOverlay } from '../InspectOverlay.js';
import { LiveFrame, type FrameResult } from '../LiveFrame.js';
import { whileOn, type PartInspecting } from '../PartSide.js';
import { chosenAnchors, frameLinks } from '../useInspect.js';
import { fills, type Filled } from '../FilledStage.js';
import { contentAt } from '../folders.js';
import { drawingOf, type Design, type ScreenDef } from '../model.js';
import { LiveSaid, NotLoading } from '../ReviewStage.js';
import type { BoardZoom } from '../useBoardZoom.js';
import { useFit } from '../useFit.js';
import type { ReviewView } from '../useReviewView.js';
import type { ReadyWorkspace } from '../workspace.js';
import { artContent, type ArtContent } from './artContent.js';
import { ART, BOARD, BOARD_FILE, boardOf, useId, type Art } from './board.js';
import type { Page } from './pages.js';

type Rects = Record<string, Rect[]>;

/** How much smaller each artwork is drawn to stay in its cell, from the size it first had, and which
    draw nothing even so. */
function useArt(page: Page) {
  const [zooms, setZooms] = useState<Record<string, number>>({});
  const [blank, setBlank] = useState<ReadonlySet<string>>(new Set<string>());
  const anchors = useMemo(
    () => (page.id === 'artwork' ? page.items.map((_, k) => ({ file: BOARD_FILE, id: useId(k) })) : []),
    [page],
  );
  const measure = (rects: Rects) => {
    // The frame leaves out what takes no room.
    const none = anchors.filter((a) => !rects[anchorKey(a)]?.length).map((a) => a.id);
    if (none.length !== blank.size || !none.every((id) => blank.has(id))) setBlank(new Set(none));
    const found = anchors.flatMap((anchor): [string, number][] => {
      const at = rects[anchorKey(anchor)]?.[0];
      if (!at) return [];
      const zoom = zooms[anchor.id];
      const fit = Math.min(ART.width / at.w, ART.height / at.h);
      if (zoom === undefined) return [[anchor.id, Math.min(1, fit)]];
      // A picture read since it was first measured can be larger than its cell.
      return fit < 0.99 ? [[anchor.id, zoom * fit]] : [];
    });
    if (found.length > 0) setZooms({ ...zooms, ...Object.fromEntries(found) });
  };
  return { art: { zooms, blank }, anchors, measure };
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
  /** Inspect, while it is on. */
  inspected?: PartInspecting | undefined;
  /** The caption, in place of the page's own. */
  said?: { what: string; note?: string | undefined } | undefined;
  /** The room, where FilledStage measures it. */
  fit?: Filled | undefined;
}

/** The design with the board as one more screen. */
function drawingFor(props: StageProps & { reads: ArtContent }, html: string) {
  const { workspace, screen, page, look, pin, reads } = props;
  const screens = { ...workspace.design.html, [BOARD]: html };
  const design: Design = { ...workspace.design, schema: reads.schema as Design['schema'], html: screens };
  const content = contentAt(design, BOARD, look.profile.id);
  const state = { id: 'default', open: null };
  return drawingOf(design, {
    screen: { id: BOARD, title: page.title, profiles: screen.profiles, states: [state] },
    state,
    profile: look.profile.id,
    skin: look.skin.id,
    // The board is no screen, and a design need not have content for the profile.
    fixture: { ...content, ...reads.content },
    pin,
    inspect: props.inspected?.inspect.on === true,
  });
}

type Framed = StageProps & { art: Art; reads: ArtContent; anchors: Anchor[]; measure: (rects: Rects) => void };

/** Inspect's outlines, while it is on. */
function Outlines(props: { inspected: PartInspecting | undefined; rects: Rects; scale: number; width: number }) {
  const { inspected, ...at } = props;
  const inspect = whileOn(inspected);
  return inspect && inspected && <InspectOverlay {...at} inspect={inspect} name={inspected.subject.name} />;
}

/** The live frame with the pins over it: the page laid out `width` wide, `height` tall on the
    viewer's page. */
function Board(props: Framed & { width: number; scale: number; height: number }) {
  const { page, changed, marks, width, scale, height } = props;
  const [result, setResult] = useState<FrameResult>();
  const [rects, setRects] = useState<Rects>({});
  const drawing = drawingFor(props, boardOf(page, changed, { ...props.art, data: props.reads.data }));
  const failed = drawing.ok ? (result && !result.ok ? result.reason : null) : drawing.reason;
  const inspect = whileOn(props.inspected);
  return (
    <div
      className={failed === null ? 'dz-fw' : 'dz-fw is-failed'}
      data-w={width}
      {...fills(props.fit)}
      style={{ width: width * scale, height }}
    >
      {drawing.ok && (
        <LiveFrame
          payload={drawing.payload}
          width={width}
          height={height / scale}
          scale={scale}
          title={`${page.title} page of the stylesheet, live`}
          onResult={setResult}
          anchors={[...(anchorsOf(marks) ?? []), ...chosenAnchors(inspect), ...props.anchors]}
          reveal={marks?.pins.find((p) => p.selected)}
          onRects={(found) => {
            setRects(found);
            props.measure(found);
          }}
          onPick={props.onPick}
          {...frameLinks(inspect)}
        />
      )}
      {marks && (
        <FrameMarks {...{ marks, rects, scale }} onSelect={props.onSelect} width={width} height={height / scale} />
      )}
      <Outlines inspected={props.inspected} {...{ rects, scale, width }} />
      {failed !== null && <NotLoading reason={failed} onRetry={undefined} />}
    </div>
  );
}

export function StylesheetStage(props: StageProps) {
  const { workspace, page, look, zoom, onScale } = props;
  const { viewport } = look;
  const own = useFit(viewport.width, viewport.height);
  const { ref } = own;
  const { room } = props.fit ?? own;
  // A page is no screen: it is laid out as wide as the stage, or the size chosen where that is
  // narrower, and read at 100 %. Width fills the stage with it, and zoom goes on from there.
  const width = room.width > 0 ? Math.min(viewport.width, Math.floor(room.width)) : viewport.width;
  const scale = zoom.scaleOf({ scale: 1, wide: room.width > 0 ? room.width / width : 1 });
  const art = useArt(page);
  const reads = useMemo(
    () => artContent(workspace.design, page, look.profile.id),
    [workspace.design, page, look.profile.id],
  );
  const percent = Math.round(scale * 100);
  useEffect(() => onScale(percent), [percent, onScale]);
  return (
    <div className="dz-fit" ref={ref}>
      <figure className="dz-fig" style={{ width: width * scale }}>
        <PageCaption
          what={props.said?.what ?? [page.title, look.skin.label].join(' · ')}
          from={props.said ? props.said.note : <LiveSaid workspace={workspace} />}
        />
        {/* The frame fills the stage, and a long page scrolls inside it. */}
        <Board {...props} {...art} reads={reads} width={width} scale={scale} height={Math.max(1, room.height)} />
      </figure>
    </div>
  );
}
