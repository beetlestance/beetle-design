/* The component on the stage, or a sheet's components: their kinds, live, each named where there is
   more than one, and the pins of their comments. Fit fits the drawings, not the page: the frame keeps the viewport's width, so the design
   is the one of that size, and the stage shows the part of it that is drawn on. */
import { useEffect, useEffectEvent, useMemo, useState, type ReactNode } from 'react';
import { useBoardSteps } from './useBoardSteps.js';
import { notesOf, SheetHeads, useReveal, useScrollTo } from './SheetHeads.js';
import { PageCaption, sizeSaid } from '../../components/PageCaption.js';
import { anchorKey, type Anchor, type Condition, type Hit, type Measured, type Rect } from '../../../frame/protocol.js';
import { fills, type Filled } from './FilledStage.js';
import { boardOf, cellOf, EDGE, partsOf, rootOfKind, sectionOf, withBoard, type Staged } from './componentBoard.js';
import { anchorsOf, FrameMarks, type Marks } from './FrameMarks.js';
import { InspectOverlay } from './InspectOverlay.js';
import { LiveFrame, type FrameResult } from './LiveFrame.js';
import { whileOn, type PartInspecting } from './PartSide.js';
import { chosenAnchors, frameLinks } from './useInspect.js';
import { drawingOf, titleOf, type Design, type Drawing } from './model.js';
import { LiveSaid, NotLoading } from './ReviewStage.js';
import type { BoardZoom } from './useBoardZoom.js';
import { acrossOf, downOf, fitOf, useDrawingSize, type Extent, type Reach } from './useDrawingSize.js';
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
  /** The room, where FilledStage measures it. */
  fit?: Filled | undefined;
}

export interface Fitted {
  fit: number;
  /** The drawing's height, in the page's pixels. */
  tall: number;
}

export interface Compared {
  /** The caption, in place of the component's own. */
  what: string;
  note: ReactNode;
  /** How many sides share the stage; undefined where each has a box of its own. */
  across?: number | undefined;
  /** The largest Fit and the taller drawing, so that both sides have one scale and one height. */
  most: Fitted | undefined;
  /** This side's own. */
  onFit: (own: Fitted) => void;
  /** How the frame drew its elements, for this combination; absent where nothing is compared by
      what was drawn. */
  combo?: string | undefined;
  onLook?: ((elements: Measured[] | undefined, combo: string) => void) | undefined;
  /** Names the chosen change, where this side is the one to bring into view. */
  reveal?: string | undefined;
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
  return { width, height, left, top: 0, frame: height / scale };
}

/** A component that places itself on the page, as a menu does, is not in the middle of it: the page
    is moved so that the drawing is in the middle of the box, and never past the page's own edge. */
function centred(at: ReturnType<typeof placed>, across: Reach | undefined, page: number, scale: number) {
  const beyond = at.width - page;
  if (!across || beyond >= 0) return at;
  const left = at.width / 2 - ((across.from + across.to) / 2) * scale;
  return { ...at, left: Math.max(beyond, Math.min(0, left)) };
}

/** Compared, the box is as high as the drawings and shows the part of the page they are on: the page
    keeps its own height, so that nothing in it is laid out anew. */
function boxed(at: ReturnType<typeof placed>, down: Reach | undefined, tall: number, scale: number) {
  if (!down) return at;
  const high = Math.min(at.frame, tall);
  const from = Math.max(0, Math.min((down.from + down.to - high) / 2, at.frame - high));
  return { ...at, height: high * scale, top: -from * scale };
}

/** Fit shows a component whole; a sheet, which scrolls, to its width and no larger than it is. */
const fitOfPage = ({ sheet }: Staged, room: Extent, drawing: Extent | undefined) =>
  sheet === undefined ? fitOf(room, drawing) : Math.min(1, fitOf({ width: room.width, height: Infinity }, drawing));

/** The width the kinds wrap at: the room there is, and on a sheet at least its widest drawing, which
    the sheet is then drawn smaller to fit. */
function wrapOf(room: Extent, cell: number, viewport: number) {
  if (room.width <= 0) return viewport;
  return Math.round(Math.min(viewport, Math.max(room.width, cell ? cell + 2 * EDGE : 0)));
}

/** Everything the board depends on but its own drawing: what is drawn and in which look, and the
    room it has; the zoom is not part of it. A sheet, which fits its width, takes no account of the
    room's height. */
function useSettingOf({ staged, look, viewport, conditions }: ComponentStageProps, room: Extent) {
  const what = useMemo(() => JSON.stringify([staged.design.versionId, staged.markup, staged.fixture]), [staged]);
  const high = staged.sheet === undefined ? room.height : 0;
  const how = [look.skin.id, look.profile.id, conditions, viewport.width, viewport.height];
  return `${what}${JSON.stringify([how, room.width, high])}`;
}

/** What the frame is asked the places of: the marks', the inspected, the page's own and, on a sheet,
    each kind's outermost element. */
function askedOf({ staged, marks, inspected }: ComponentStageProps, own: Anchor[]): Anchor[] {
  const roots = staged.sheet === undefined ? [] : staged.kinds.map((_, k) => rootOfKind(k));
  return [...(anchorsOf(marks) ?? []), ...chosenAnchors(whileOn(inspected)), ...own, ...roots];
}

/** What a compared side shares with the other: one Fit, and a box as high as the taller drawing. */
function useShared(compared: Compared | undefined, own: { fit: number; down: Reach | undefined }) {
  const { fit, down } = own;
  const { most, onFit } = compared ?? {};
  const tall = down ? down.to - down.from : 0;
  const drawn = down !== undefined;
  useEffect(() => {
    if (drawn) onFit?.({ fit, tall });
  }, [fit, tall, drawn]);
  return {
    fit: Math.min(fit, most?.fit ?? fit),
    boxOf: (at: ReturnType<typeof placed>, scale: number) =>
      compared ? boxed(at, down, Math.max(tall, most?.tall ?? 0), scale) : at,
  };
}

/** The page drawn, its scale and its place on the stage. */
function useBoard(props: ComponentStageProps, rects: Record<string, Rect[]>) {
  const { staged, look, viewport, zoom } = props;
  const own = useFit(viewport.width, viewport.height, props.compared?.across);
  const { ref } = own;
  const { room, wide } = props.fit ?? own;
  const setting = useSettingOf(props, room);
  const sections = staged.sheet === undefined ? [] : staged.groups.map((_, n) => sectionOf(n));
  const kinds = staged.kinds.map((_, k) => cellOf(k));
  const cells = [...kinds, ...sections];
  const parts = useMemo(() => partsOf(staged), [staged]);
  const steps = useBoardSteps();
  const html = boardOf(staged, {
    wrap: wrapOf(room, steps.cell, viewport.width),
    widest: viewport.width - 2 * EDGE,
    // The scale Fit last came to, which its names are sized for.
    room: steps.small,
    notes: steps.notes,
  });
  const page = [html, look.skin.id, look.profile.id, JSON.stringify(props.conditions)].join();
  const [frame, setFrame] = useState<Extent>({ width: viewport.width, height: viewport.height });
  const measure = { cells, parts, rects, frame };
  const drawing = useDrawingSize(page, measure);
  const fit = fitOfPage(staged, room, drawing);
  const shared = useShared(props.compared, { fit, down: drawing && downOf(measure) });
  const scale = zoom.scaleOf({ scale: shared.fit, wide });
  const widths = staged.sheet === undefined ? [] : kinds.map((a) => rects[anchorKey(a)]?.[0]?.w ?? 0);
  steps.take({ of: setting, fit: shared.fit, cell: Math.max(0, ...widths), notes: notesOf(staged, rects) });
  const across = staged.sheet === undefined && drawing ? acrossOf(measure) : undefined;
  const at = centred(placed(staged, room, drawing, viewport.width, scale), across, viewport.width * scale, scale);
  if (frame.width !== viewport.width || Math.abs(frame.height - at.frame) > 1)
    setFrame({ width: viewport.width, height: at.frame });
  const anchors = askedOf(props, [...cells, ...parts]);
  const drawn = drawing !== undefined;
  return {
    ref,
    scale,
    at: shared.boxOf(at, scale),
    anchors,
    drawn,
    notes: steps.notes,
    design: withBoard(staged.design, html),
  };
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
function saidOf(props: ComponentStageProps, live: ReactNode) {
  const { compared } = props;
  if (!compared) return { what: captionOf(props), from: live, onMeasured: undefined, look: undefined };
  return { what: compared.what, from: compared.note, onMeasured: compared.onLook, look: compared.combo };
}

/** A side that cannot be drawn says so to the comparison, and the outlined change is brought into
    view once the frame says where it is. */
function useComparing({ compared, marks }: ComponentStageProps, failed: unknown, rects: Record<string, Rect[]>) {
  const { combo, onLook, reveal } = compared ?? {};
  const broken = useEffectEvent(() => onLook?.(undefined, combo ?? ''));
  useEffect(() => {
    if (failed !== undefined) broken();
  }, [failed, combo]);
  const [box] = marks.boxes;
  return useReveal(reveal, box !== undefined && !!rects[anchorKey(box)]?.length);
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

/** `data-unsettled` until the frame has said where its drawings are. */
const unsettled = (failed: unknown, rects: Record<string, Rect[]>) =>
  (failed === undefined && Object.keys(rects).length === 0) || undefined;

export function ComponentStage(props: ComponentStageProps) {
  const { workspace, staged, look, viewport, marks, onPick, onSelect, onElements, onScale } = props;
  const inspect = whileOn(props.inspected);
  const [result, setResult] = useState<FrameResult>();
  const [rects, setRects] = useState<Record<string, Rect[]>>({});
  const { ref, scale, at, anchors, drawn, notes, design } = useBoard(props, rects);
  const heads = useScrollTo(props.staged.sheet === undefined ? undefined : props.name, drawn);
  const percent = Math.round(scale * 100);
  useEffect(() => onScale(percent), [percent, onScale]);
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
  const said = saidOf(props, <LiveSaid workspace={workspace} />);
  const figure = useComparing(props, failed, rects);
  return (
    <div className="dz-fit" ref={ref}>
      <figure className="dz-fig" ref={figure} style={{ width: at.width }}>
        <PageCaption what={said.what} from={said.from} />
        <div
          className={failed === undefined ? 'dz-fw' : 'dz-fw is-failed'}
          data-w={at.width / scale}
          {...fills(props.fit)}
          data-unsettled={unsettled(failed, rects)}
          style={{ width: at.width, height: at.height }}
        >
          <div
            className="cp-page"
            style={{ left: at.left, top: at.top, width: viewport.width * scale, height: at.frame * scale }}
          >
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
