/* The component on the stage, or a sheet's components: their kinds, live, each named where there is
   more than one, and the pins of their comments. Fit fits the drawings, not the page: the frame keeps the viewport's width, so the design
   is the one of that size, and the stage shows the part of it that is drawn on. */
import { useEffect, useMemo, useState } from 'react';
import { SheetHeads, useScrollTo } from './SheetHeads.js';
import { PageCaption, sizeSaid } from '../../components/PageCaption.js';
import { anchorKey, type Anchor, type Condition, type Hit, type Rect } from '../../../frame/protocol.js';
import { useSides } from '../sides/context.js';
import {
  boardOf,
  cellOf,
  EDGE,
  LABEL_ROOM,
  labelOf,
  partsOf,
  rootOfKind,
  sectionOf,
  withBoard,
  type Staged,
} from './componentBoard.js';
import { anchorsOf, FrameMarks, type Marks } from './FrameMarks.js';
import { LiveFrame, type FrameResult } from './LiveFrame.js';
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
}

/** Under each kind, on the page's own scale. */
function Labels({ staged, rects, scale }: { staged: Staged; rects: Record<string, Rect[]>; scale: number }) {
  // Below 1:1 the room under a kind is made larger, and the label stays near the drawing.
  const down = LABEL_ROOM / Math.min(1, scale) - 12;
  if (!staged.groups.some((g) => g.several)) return null;
  return (
    <ul className="cp-labels" aria-label="Kinds">
      {staged.kinds.map(({ component, variant }, k) => {
        const at = rects[anchorKey(cellOf(k))]?.[0];
        const label = labelOf(staged, k);
        if (!at || !label) return null;
        return (
          <li
            key={`${component} ${variant}`}
            style={{ left: (at.x + at.w / 2) * scale, top: (at.y + at.h - down) * scale }}
          >
            {label}
          </li>
        );
      })}
    </ul>
  );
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
    where that is larger, and the frame stands in the middle of it. */
function placed(room: Extent, drawing: Extent | undefined, viewport: number, scale: number) {
  const width = Math.max(Math.min(room.width, viewport * scale), (drawing?.width ?? 0) * scale);
  const height = Math.max(room.height, (drawing?.height ?? 0) * scale);
  return { width, height, left: (width - viewport * scale) / 2, frame: height / scale };
}

/** Fit shows a component whole; a sheet, which scrolls, to its width and no larger than it is. */
const fitOfPage = ({ sheet }: Staged, room: Extent, drawing: Extent | undefined) =>
  sheet === undefined ? fitOf(room, drawing) : Math.min(1, fitOf({ width: room.width, height: Infinity }, drawing));

/** The page drawn, its scale and its place on the stage. */
function useBoard(props: ComponentStageProps, rects: Record<string, Rect[]>) {
  const { staged, look, viewport, zoom, marks } = props;
  const { ref, room, wide } = useFit(viewport.width, viewport.height);
  const fitted = zoom.free === undefined && zoom.size === 'fit';
  const sections = staged.sheet === undefined ? [] : staged.groups.map((_, n) => sectionOf(n));
  const cells = [...staged.kinds.map((_, k) => cellOf(k)), ...sections];
  const parts = useMemo(() => partsOf(staged), [staged]);
  // A chosen size does not depend on the drawings, so their labels can be given room at it.
  const chosen = fitted ? 1 : zoom.scaleOf({ scale: 1, wide });
  const html = boardOf(staged, {
    wrap: Math.round(room.width > 0 ? Math.min(viewport.width, room.width) : viewport.width),
    widest: viewport.width - 2 * EDGE,
    room: Math.ceil(4 / Math.min(1, chosen)) / 4,
  });
  const page = [html, look.skin.id, look.profile.id, JSON.stringify(props.conditions)].join();
  const [frame, setFrame] = useState<Extent>({ width: viewport.width, height: viewport.height });
  const drawing = useDrawingSize(page, { cells, parts, rects, frame });
  const scale = zoom.scaleOf({ scale: fitOfPage(staged, room, drawing), wide });
  const at = placed(room, drawing, viewport.width, scale);
  if (frame.width !== viewport.width || Math.abs(frame.height - at.frame) > 1)
    setFrame({ width: viewport.width, height: at.frame });
  const roots = staged.sheet === undefined ? [] : staged.kinds.map((_, k) => rootOfKind(k));
  const anchors = [...(anchorsOf(marks) ?? []), ...cells, ...roots, ...parts];
  return { ref, scale, at, anchors, drawn: drawing !== undefined, design: withBoard(staged.design, html) };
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

export function ComponentStage(props: ComponentStageProps) {
  const { workspace, staged, look, viewport, marks, onPick, onSelect, onElements, onScale } = props;
  const [result, setResult] = useState<FrameResult>();
  const [rects, setRects] = useState<Record<string, Rect[]>>({});
  const { ref, scale, at, anchors, drawn, design } = useBoard(props, rects);
  const heads = useScrollTo(props.staged.sheet === undefined ? undefined : props.name, drawn);
  const percent = Math.round(scale * 100);
  useEffect(() => onScale(percent), [percent, onScale]);
  const { both } = useSides();
  const drawing = drawingOf(design, {
    screen: staged.screen,
    state: staged.state,
    profile: look.profile.id,
    skin: look.skin.id,
    pin: true,
    fixture: staged.fixture,
    conditions: props.conditions,
  });
  const failed = failureOf(staged, drawing, result);
  return (
    <div className="dz-fit" ref={ref}>
      <figure className="dz-fig" style={{ width: at.width }}>
        <PageCaption what={captionOf(props)} from={liveWords(workspace, both)} />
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
              />
            )}
            {drawing.ok && <SheetHeads ref={heads} staged={staged} rects={rects} scale={scale} />}
            {drawing.ok && <Labels staged={staged} rects={rects} scale={scale} />}
            {drawing.ok && (
              <FrameMarks {...{ marks, rects, scale, onSelect }} width={viewport.width} height={at.frame} />
            )}
          </div>
          {failed !== undefined && <NotLoading reason={failed} onRetry={undefined} />}
        </div>
      </figure>
    </div>
  );
}
