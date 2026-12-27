/* The component on the stage, or a sheet's components: their kinds, live, each named where there is
   more than one, and the pins of their comments. Fit fits the drawings, not the page: the frame keeps the viewport's width, so the design
   is the one of that size, and the stage shows the part of it that is drawn on. */
import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { notesOf, SheetHeads, useScrollTo } from './SheetHeads.js';
import { PageCaption, sizeSaid } from '../../components/PageCaption.js';
import { anchorKey, type Anchor, type Condition, type Hit, type Measured, type Rect } from '../../../frame/protocol.js';
import { useSides } from '../sides/context.js';
import { boardOf, cellOf, EDGE, partsOf, rootOfKind, sectionOf, withBoard, type Staged } from './componentBoard.js';
import { anchorsOf, FrameMarks, type Marks } from './FrameMarks.js';
import { InspectOverlay } from './InspectOverlay.js';
import { LiveFrame, type FrameResult } from './LiveFrame.js';
import { whileOn, type PartInspecting } from './PartSide.js';
import { chosenAnchors, frameLinks } from './useInspect.js';
import { drawingOf, titleOf, type Design, type Drawing } from './model.js';
import { liveWords, NotLoading } from './ReviewStage.js';
import type { BoardZoom } from './useBoardZoom.js';
import { fitOf, useDrawingSize, type Extent } from './useDrawingSize.js';
import { useFit } from './useFit.js';
import type { ReadyWorkspace } from './workspace.js';

type Viewport = Design['file']['viewports'][number];

export interface ComponentStageProps {
  workspace: ReadyWorkspace;
  staged: Staged;
  name: string;
  look: { skin: { id: string; label: string }; profile: { id: string } };
  viewport: Viewport;
  conditions: Condition[] | undefined;
  zoom: BoardZoom;
  onScale: (percent: number) => void;
  marks: Marks;
  onPick: (hit: Hit | null) => void;
  onSelect: (comment: string) => void;
  onElements: ((anchors: Anchor[]) => void) | undefined;
  /** Inspect, while it is on. */
  inspected?: PartInspecting | undefined;
  /** Where the component is compared with itself at another version. */
  compared?: Compared | undefined;
}

export interface Compared {
  /** The caption, in place of the component's own. */
  what: string;
  note: ReactNode;
  /** How many sides share the stage. */
  across: number;
  /** The largest Fit, so that both sides are drawn at one scale, and this side's own. */
  most: number | undefined;
  onFit: (fit: number) => void;
  /** How the frame drew its elements, for this combination. */
  combo: string;
  onLook: (elements: Measured[] | undefined, combo: string) => void;
}

function captionOf({ name, look, viewport, staged }: ComponentStageProps): string {
  const sum = (of: 'more' | 'broken') => staged.groups.reduce((n, g) => n + g[of], 0);
  const more = sum('more');
  const broken = sum('broken');
  const kinds = (n: number) => `${n} ${n === 1 ? 'kind' : 'kinds'}`;
  const left = [
    ...(more > 0 ? [`${more} more ${more === 1 ? 'kind' : 'kinds'} not shown`] : []),
    ...(broken > 0 && staged.kinds.length > 0 ? [`${kinds(broken)} cannot be drawn`] : []),
  ];
  return [staged.sheet ?? titleOf(name), look.skin.label, sizeSaid(viewport.label, viewport.width), ...left].join(
    ' · ',
  );
}

/** Where the frame goes on the stage: the box takes the room there is, or the drawings' own size
    where that is larger. A component alone has the frame in the middle of it; a sheet starts at its
    left, so that what the frame has beyond the room is cut at the right. */
function placed({ sheet }: Staged, room: Extent, drawing: Extent | undefined, viewport: number, scale: number) {
  const width = Math.max(Math.min(room.width, viewport * scale), (drawing?.width ?? 0) * scale);
  const height = Math.max(room.height, (drawing?.height ?? 0) * scale);
  const left = sheet === undefined ? (width - viewport * scale) / 2 : 0;
  return { width, height, left, frame: height / scale };
}

/** Fit shows a component whole; a sheet, which scrolls, to its width and no larger than it is. */
const fitOfPage = ({ sheet }: Staged, room: Extent, drawing: Extent | undefined) =>
  sheet === undefined ? fitOf(room, drawing) : Math.min(1, fitOf({ width: room.width, height: Infinity }, drawing));

/** The width the kinds wrap at: the room there is, and on a sheet at least its widest drawing, which
    the sheet is then drawn smaller to fit. */
function wrapOf({ sheet, kinds }: Staged, room: Extent, rects: Record<string, Rect[]>, viewport: number) {
  if (room.width <= 0) return viewport;
  const cells = sheet === undefined ? [] : kinds.map((_, k) => rects[anchorKey(cellOf(k))]?.[0]?.w ?? 0);
  return Math.round(Math.min(viewport, Math.max(room.width, ...cells.map((w) => w + 2 * EDGE))));
}

/** The page drawn, its scale and its place on the stage. */
function useBoard(props: ComponentStageProps, rects: Record<string, Rect[]>) {
  const { staged, look, viewport, zoom, marks } = props;
  const { across, most, onFit }: Partial<Compared> = props.compared ?? {};
  const { ref, room, wide } = useFit(viewport.width, viewport.height, across);
  const sections = staged.sheet === undefined ? [] : staged.groups.map((_, n) => sectionOf(n));
  const cells = [...staged.kinds.map((_, k) => cellOf(k)), ...sections];
  const parts = useMemo(() => partsOf(staged), [staged]);
  // The scale the page was last drawn at, which its names are sized for.
  const [small, setSmall] = useState(1);
  const notes = notesOf(staged, rects);
  const html = boardOf(staged, {
    wrap: wrapOf(staged, room, rects, viewport.width),
    widest: viewport.width - 2 * EDGE,
    room: small,
    notes,
  });
  const page = [html, look.skin.id, look.profile.id, JSON.stringify(props.conditions)].join();
  const [frame, setFrame] = useState<Extent>({ width: viewport.width, height: viewport.height });
  const drawing = useDrawingSize(page, { cells, parts, rects, frame });
  const fit = fitOfPage(staged, room, drawing);
  const scale = zoom.scaleOf({ scale: Math.min(fit, most ?? fit), wide });
  useEffect(() => {
    if (drawing) onFit?.(fit);
  }, [fit, drawing]);
  // In steps, so that the page is not drawn anew for every pixel of the stage.
  const needed = Math.ceil(10 / Math.min(1, scale)) / 10;
  if (needed !== small) setSmall(needed);
  const at = placed(staged, room, drawing, viewport.width, scale);
  if (frame.width !== viewport.width || Math.abs(frame.height - at.frame) > 1)
    setFrame({ width: viewport.width, height: at.frame });
  const roots = staged.sheet === undefined ? [] : staged.kinds.map((_, k) => rootOfKind(k));
  const chosen = chosenAnchors(whileOn(props.inspected));
  const anchors = [...(anchorsOf(marks) ?? []), ...chosen, ...cells, ...roots, ...parts];
  const drawn = drawing !== undefined;
  return { ref, scale, at, anchors, drawn, notes, design: withBoard(staged.design, html) };
}

/** Why there is nothing to show: no kind draws, or the page does not. */
function failureOf(
  { kinds, groups }: Staged,
  drawing: Drawing,
  result: FrameResult | undefined,
): string | null | undefined {
  if (kinds.length === 0) return groups.find((g) => g.reason)?.reason ?? undefined;
  if (!drawing.ok) return drawing.reason;
  return result && !result.ok ? result.reason : undefined;
}

/** The caption's words, and what the frame reports: the comparison's where there is one. */
function saidOf(props: ComponentStageProps, live: ReturnType<typeof liveWords>) {
  const { compared } = props;
  if (!compared) return { what: captionOf(props), from: live, onMeasured: undefined, look: undefined };
  return { what: compared.what, from: compared.note, onMeasured: compared.onLook, look: compared.combo };
}

/** Inspect's outlines, while it is on. */
function Outlines(props: {
  inspected: PartInspecting | undefined;
  rects: Record<string, Rect[]>;
  scale: number;
  width: number;
}) {
  const { inspected, ...at } = props;
  const inspect = whileOn(inspected);
  return inspect && inspected && <InspectOverlay {...at} inspect={inspect} name={inspected.subject.name} />;
}

export function ComponentStage(props: ComponentStageProps) {
  const { workspace, staged, look, viewport, marks, onPick, onSelect, onElements, onScale } = props;
  const inspect = whileOn(props.inspected);
  const [result, setResult] = useState<FrameResult>();
  const [rects, setRects] = useState<Record<string, Rect[]>>({});
  const { ref, scale, at, anchors, drawn, notes, design } = useBoard(props, rects);
  const heads = useScrollTo(props.staged.sheet === undefined ? undefined : props.name, drawn);
  const percent = Math.round(scale * 100);
  useEffect(() => onScale(percent), [percent, onScale]);
  const { both } = useSides();
  const drawing = drawingOf(design, {
    screen: staged.screen,
    state: staged.state,
    profile: look.profile.id,
    skin: look.skin.id,
    pin: !inspect,
    inspect: inspect !== undefined,
    fixture: staged.fixture,
    conditions: props.conditions,
  });
  const failed = failureOf(staged, drawing, result);
  const said = saidOf(props, liveWords(workspace, both));
  return (
    <div className="dz-fit" ref={ref}>
      <figure className="dz-fig" style={{ width: at.width }}>
        <PageCaption what={said.what} from={said.from} />
        <div
          className={failed === undefined ? 'dz-fw' : 'dz-fw is-failed'}
          data-w={at.width / scale}
          style={{ width: at.width, height: at.height }}
        >
          <div className="cp-page" style={{ left: at.left, width: viewport.width * scale, height: at.height }}>
            {drawing.ok && (
              <LiveFrame
                payload={drawing.payload}
                width={viewport.width}
                height={at.frame}
                scale={scale}
                title={staged.sheet ? `${staged.sheet} components, live` : `${titleOf(props.name)} component, live`}
                onResult={setResult}
                anchors={anchors}
                onRects={setRects}
                onPick={onPick}
                onElements={onElements}
                onMeasured={said.onMeasured}
                look={said.look}
                {...frameLinks(inspect)}
              />
            )}
            {drawing.ok && <SheetHeads ref={heads} {...{ staged, rects, notes, scale }} />}
            {drawing.ok && (
              <FrameMarks {...{ marks, rects, scale, onSelect }} width={viewport.width} height={at.frame} />
            )}
            {drawing.ok && <Outlines inspected={props.inspected} {...{ rects, scale }} width={viewport.width} />}
          </div>
          {failed !== undefined && <NotLoading reason={failed} onRetry={undefined} />}
        </div>
      </figure>
    </div>
  );
}
