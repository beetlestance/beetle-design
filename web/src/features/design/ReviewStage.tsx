/* The live page under review with its caption: what is shown, and whether it is live, just updated
   or an older version. A state that does not load says why. */
import { useEffect, useMemo, useState } from 'react';
import * as m from 'motion/react-m';
import { shifting, still, timing } from '../../components/motion.js';
import { Message } from '../../components/Message.js';
import { PageCaption, sizeSaid } from '../../components/PageCaption.js';
import { useSides } from '../sides/context.js';
import type { Anchor, Condition, Hit, Rect } from '../../../frame/protocol.js';
import { anchorsOf, FrameMarks, revealOf, type Marks } from './FrameMarks.js';
import { useOtherUses, type OtherUses } from './otherUses.js';
import { LiveFrame, type FrameResult } from './LiveFrame.js';
import { InspectOverlay } from './InspectOverlay.js';
import { frameLinks, type Inspecting } from './useInspect.js';
import { partName } from './partName.js';
import { PlayRings } from './PlayRings.js';
import type { Play } from './usePlay.js';
import { replayOf } from './moves.js';
import { drawingOf, stateName, type Design, type Drawing, type Look } from './model.js';
import { useFit } from './useFit.js';
import type { BoardZoom } from './useBoardZoom.js';
import { statusLabel } from './versions.js';
import type { ReadyWorkspace } from './workspace.js';

type Viewport = Design['file']['viewports'][number];

/** What is on besides the design's own content: Break UI's content, then the conditions. 320 px is
    said by the size. */
interface On {
  said?: string | undefined;
  conditions?: Condition[] | undefined;
  /** Play, which says while it runs that the place is not drawn for the one viewed as. */
  play?: Play;
}

const UNDER: Record<Condition, string> = { text200: 'Text at 200 %', rtl: 'Right to left' };

/** What the caption ends in while the page runs: the flow's goal, and that the place is not drawn for
    the one viewed as. */
function runningSaid(play: Play | undefined): string {
  const goal = play?.guide.goal;
  const words = ['Running', goal && `Goal: ${goal}`, play?.notDrawn];
  return words
    .filter(Boolean)
    .map((word) => ` · ${word}`)
    .join('');
}

/** With content that is not the design's own, the plain state goes without saying. */
function captionOf(design: Design, look: Look, viewport: Viewport, { said, conditions = [], play }: On): string {
  const skin = design.file.skins.find((s) => s.id === look.skin)?.label ?? look.skin;
  const running = look.run ? runningSaid(play) : '';
  const size = sizeSaid(viewport.label, viewport.width);
  const state = said !== undefined && look.state.open === null ? [] : [stateName(look.state.id)];
  const on = [...(said === undefined ? [] : [said]), ...conditions.map((c) => UNDER[c])];
  const parts = [look.screen.title, ...state, ...on, skin, size];
  return `${parts.join(' · ')}${running}`;
}

/** What the caption says of the version on screen; a project with no screenshots says which side
    this is here, having none to switch to. */
function liveWords({ answer, version, older, updated, direction }: ReadyWorkspace, both: boolean): string {
  if (direction && direction.state !== 'open') return `${direction.state === 'used' ? 'Used' : 'Closed'} · read only`;
  const label = statusLabel(answer.versions, version);
  if (older) return `${label} · read only`;
  if (direction) return updated ? 'Updated just now' : 'Live';
  if (updated) return `Updated just now · ${label}`;
  return both ? `Live · ${label}` : 'Design · live';
}

/** In the page's place: why there is none. Only a page that was drawn and failed is worth another
    try; what the version's files lack stays lacking. */
export function NotLoading({ reason, onRetry }: { reason: string | null; onRetry: (() => void) | undefined }) {
  return (
    <div className="dz-failed stage-note">
      <Message
        role="alert"
        art="noload"
        title="This state does not load"
        actions={
          onRetry && (
            <button type="button" className="btn" onClick={onRetry}>
              Retry
            </button>
          )
        }
      >
        <p>{reason}</p>
      </Message>
    </div>
  );
}

/** The same words with the dot of what is live. */
export function LiveSaid({ workspace }: { workspace: ReadyWorkspace }) {
  const { both } = useSides();
  return (
    <>
      {!workspace.older && <span className="dz-dot" aria-hidden="true" />}
      {liveWords(workspace, both)}
    </>
  );
}

function Caption(props: { workspace: ReadyWorkspace; what: string; hidden: boolean }) {
  const { workspace, what, hidden } = props;
  const { updated } = workspace;
  // In full screen the page is all there is.
  if (hidden) return null;
  return <PageCaption what={what} isNew={updated} from={<LiveSaid workspace={workspace} />} />;
}

const failureOf = (drawing: Drawing, result: FrameResult | undefined) => {
  if (!drawing.ok) return drawing.reason;
  return result && !result.ok ? result.reason : undefined;
};

const sizeOf = ({ width, height }: Viewport) => ({ width, height });

/** The elements to ask the frame for: the marks', or the one inspected. */
function anchorsIn(
  marks: Marks | undefined,
  inspect: Inspecting | undefined,
  others: OtherUses | undefined,
): Anchor[] | undefined {
  if (!inspect) return anchorsOf(marks);
  if (!inspect.chosen) return [];
  return [{ file: inspect.chosen.file, id: inspect.chosen.id }, ...(others?.anchors ?? [])];
}

/** What the frame is given for Play, before Inspect's own. */
const playLinks = (props: { play: Play; look: Look; onEscape: (() => void) | undefined }, design: Design) => ({
  play: props.play,
  guide: props.play.guide.frame,
  replay: replayOf(design, props.play, props.look),
  onEscape: props.onEscape,
});

const NO_RECTS: Record<string, Rect[]> = {};

/** What the frame answered of this screen: one frame draws screen after screen, and what it said of
    the last is not said of the next. Another try draws the page again in a new frame. */
function useAnswer(screen: string) {
  const [answer, setAnswer] = useState<{ screen: string; result?: FrameResult; rects?: Record<string, Rect[]> }>({
    screen,
  });
  const [attempt, setAttempt] = useState(0);
  const here = answer.screen === screen ? answer : { screen };
  const set = useMemo(() => {
    const of = (was: typeof answer) => (was.screen === screen ? was : { screen });
    return {
      setResult: (result: FrameResult) => setAnswer((was) => ({ ...of(was), result })),
      setRects: (rects: Record<string, Rect[]>) => setAnswer((was) => ({ ...of(was), rects })),
    };
  }, [screen]);
  const again = () => {
    setAnswer({ screen });
    setAttempt(attempt + 1);
  };
  return { result: here.result, rects: here.rects ?? NO_RECTS, ...set, attempt, again };
}

/** The scale the page is drawn at, told as a percentage; in full screen it fills the window, whatever
    the zoom. */
function useScale(
  { width, height }: Viewport,
  { zoom, full, onScale }: { zoom: BoardZoom; full: boolean; onScale: (percent: number) => void },
) {
  const { ref, ...fit } = useFit(width, height);
  const scale = full ? fit.filled : zoom.scaleOf(fit);
  const percent = Math.round(scale * 100);
  useEffect(() => onScale(percent), [percent, onScale]);
  return { ref, scale };
}

/** A panel opened or closed by a press: the board goes to its new place and size by transform
    alone, which the page in it is not told of. */
const glide = (panels: string) => ({
  layout: !still(),
  layoutDependency: panels,
  transition: { layout: shifting() ? timing('move') : { duration: 0 } },
});

export function ReviewStage(props: {
  workspace: ReadyWorkspace;
  look: Look;
  viewport: Viewport;
  /** What the content is, when it is not the design's own. */
  said?: string | undefined;
  /** What the page is drawn under, for the caption. */
  conditions?: Condition[] | undefined;
  zoom: BoardZoom;
  onScale: (scale: number) => void;
  onOpened: (id: string | null) => void;
  play: Play;
  /** Escape pressed in a page that runs, with nothing open in it. */
  onEscape: (() => void) | undefined;
  /** The page alone, as large as the window takes it. */
  full: boolean;
  /** Which panels stand beside the board: it glides when a press changes that. */
  panels: string;
  /** Pins and outlines over the page; undefined while it runs. */
  marks: Marks | undefined;
  onPick: (hit: Hit | null) => void;
  onSelect: (comment: string) => void;
  /** Asks for the elements a comment can name, while one is being written. */
  onElements: ((anchors: Anchor[]) => void) | undefined;
  /** Inspect, while it is on. */
  inspect?: Inspecting | undefined;
}) {
  const { workspace, look, viewport, onOpened, marks, onPick, onSelect, onElements, inspect } = props;
  const { ref, scale } = useScale(viewport, props);
  const { result, setResult, rects, setRects, attempt, again } = useAnswer(look.screen.id);
  const drawing = drawingOf(workspace.design, look);
  const failed = failureOf(drawing, result);
  const others = useOtherUses(workspace.design, look, inspect?.chosen);
  return (
    <div className="dz-fit" ref={ref}>
      <figure className="dz-fig" style={{ width: viewport.width * scale }}>
        <Caption hidden={props.full} workspace={workspace} what={captionOf(workspace.design, look, viewport, props)} />
        <m.div
          {...glide(props.panels)}
          className={failed === undefined ? 'dz-fw' : 'dz-fw is-failed'}
          data-w={viewport.width}
          style={{ width: viewport.width * scale, height: viewport.height * scale }}
        >
          {drawing.ok && (
            <LiveFrame
              key={attempt}
              payload={drawing.payload}
              width={viewport.width}
              height={viewport.height}
              scale={scale}
              title={`${look.screen.title}, ${stateName(look.state.id)}, live design`}
              onResult={setResult}
              onOpened={onOpened}
              {...playLinks(props, workspace.design)}
              anchors={anchorsIn(marks, inspect, others)}
              reveal={revealOf(marks)}
              {...frameLinks(inspect)}
              onRects={setRects}
              onPick={onPick}
              onElements={onElements}
            />
          )}
          <PlayRings rings={props.play.guide.rings} scale={scale} />
          {drawing.ok && marks && <FrameMarks {...{ marks, rects, scale, onSelect }} {...sizeOf(viewport)} />}
          {drawing.ok && inspect && (
            <InspectOverlay
              {...{ inspect, rects, scale, others }}
              name={(part) => partName(workspace.design, part, look.profile, look.screen.id)}
              width={viewport.width}
            />
          )}
          {failed !== undefined && <NotLoading reason={failed} onRetry={drawing.ok ? again : undefined} />}
        </m.div>
      </figure>
    </div>
  );
}
