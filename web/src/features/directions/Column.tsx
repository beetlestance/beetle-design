/* One design on the Directions screen: its name and sentence, what can be done with it, and the
   live page. Its comments open beside the screen, and pins go on its page. */
import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import type { Anchor, Rect } from '../../../frame/protocol.js';
import { useReadOnly } from '../../app/account.js';
import { tip } from '../../components/HoverLabel.js';
import { Icon } from '../../components/Icon.js';
import { DesignComments } from '../design/DesignComments.js';
import { DesignComposer } from '../design/DesignComposer.js';
import { anchorsOf, FrameMarks, revealOf } from '../design/FrameMarks.js';
import { LiveFrame, type FrameResult } from '../design/LiveFrame.js';
import { drawingOf, stateName, type Design, type ScreenDef, type StateDef } from '../design/model.js';
import type { Kept } from '../design/kept.js';
import { useLive, useOnScreen } from '../design/onScreen.js';
import { useReviewing, type Host } from '../design/useReviewing.js';
import type { ReadyWorkspace } from '../design/workspace.js';
import type { Change } from '../design/view.js';
import { countLabel } from './model.js';
import { Message } from '../../components/Message.js';

export interface Shown {
  screen: string;
  state: string | undefined;
  skin: string;
  viewport: Design['file']['viewports'][number];
  profile: string;
}

export interface ColumnProps {
  /** `today`, or a direction's id. */
  id: string;
  name: string;
  /** Beside the name: today's version. */
  mute?: string | undefined;
  sentence: string;
  /** Undefined while its files are on their way. */
  workspace: ReadyWorkspace | undefined;
  failed: boolean;
  at: Shown;
  /** Comments not resolved. */
  count: number;
  /** Agents editing it now. */
  editing: string | undefined;
  review: string;
  /** Present for who may use it. */
  onUse?: ((head: string, from: Element) => void) | undefined;
  talking: boolean;
  onTalk: (open: boolean) => void;
  goTo: (screen: string, change: Change) => void;
  kept: Kept;
  root: Element | null;
}

/** The width an element is drawn at, followed as the window changes. */
function useWidth() {
  const [element, setElement] = useState<Element | null>(null);
  const [width, setWidth] = useState(0);
  useEffect(() => {
    if (!element) return undefined;
    const watch = new ResizeObserver(() => setWidth(element.clientWidth));
    watch.observe(element);
    return () => watch.disconnect();
  }, [element]);
  return { ref: setElement, width };
}

const NONE: ScreenDef = { id: '', title: '', profiles: [], states: [] };
const NO_STATE: StateDef = { id: '', open: null };

/** The screen and state on view as this design has them; undefined where it lacks one. */
function placeIn(design: Design | undefined, at: Shown) {
  const screen = design?.screens.find((s) => s.id === at.screen);
  const state = at.state === undefined ? screen?.states[0] : screen?.states.find((s) => s.id === at.state);
  return screen && state ? { screen, state } : undefined;
}

type Reviewing = ReturnType<typeof useReviewing>;

interface TalkProps {
  reviewing: Reviewing;
  elements: (anchors: Anchor[]) => void;
}

interface PageProps extends ColumnProps {
  workspace: ReadyWorkspace;
  screen: ScreenDef;
  state: StateDef;
  width: number;
}

/** What only the column whose comments are open has: pins, and the elements a comment can name. */
function whileTalking({ talking, reviewing, elements }: PageProps & TalkProps) {
  if (!talking) return { marks: undefined, asks: undefined };
  return { marks: reviewing.marks, asks: reviewing.writing.draft ? elements : undefined };
}

/** The live page, and while its comments are open their pins and the comment box. */
function Page(props: PageProps & TalkProps) {
  const { workspace, screen, state, at, width, talking, reviewing, name } = props;
  const [result, setResult] = useState<FrameResult>();
  const [rects, setRects] = useState<Record<string, Rect[]>>({});
  const pin = talking && reviewing.pin;
  const drawing = drawingOf(workspace.design, { screen, state, profile: at.profile, skin: at.skin, pin });
  const scale = width / at.viewport.width;
  const { marks, asks } = whileTalking(props);
  const failed = drawing.ok ? (result?.ok === false ? result.reason : null) : drawing.reason;
  return (
    <>
      {drawing.ok && width > 0 && (
        <LiveFrame
          payload={drawing.payload}
          width={at.viewport.width}
          height={at.viewport.height}
          scale={scale}
          title={`${name}: ${screen.title}, ${stateName(state.id)}, live design`}
          inert={!pin}
          onResult={setResult}
          anchors={anchorsOf(marks)}
          reveal={revealOf(marks)}
          onRects={setRects}
          onPick={reviewing.writing.pick}
          onElements={asks}
        />
      )}
      {drawing.ok && marks && (
        <FrameMarks marks={marks} rects={rects} scale={scale} {...at.viewport} onSelect={selecting(reviewing)} />
      )}
      <Failed reason={failed} />
    </>
  );
}

const selecting = (reviewing: Reviewing) => (id: string) => {
  const found = reviewing.mine.find((p) => p.comment.id === id);
  if (found) reviewing.select(found);
};

const Failed = ({ reason }: { reason: string | null }) =>
  reason === null ? null : (
    <p className="dz-failnote" role="alert">
      {reason}
    </p>
  );

/** What is on view, as the comments are told it; a design that lacks the screen has no state. */
function lookedAt(at: Shown, place: ReturnType<typeof placeIn>) {
  const look = { skin: { id: at.skin }, viewport: { id: at.viewport.id }, profile: { id: at.profile } };
  const lacking = { screen: { ...NONE, id: at.screen }, state: NO_STATE };
  return { ...(place ?? lacking), run: false, look };
}

type BodyProps = ColumnProps & { width: number; near: boolean };

const Lacking = ({ today }: { today: boolean }) => (
  <Message small>{today ? 'Not in today’s design' : 'Not in this direction'}</Message>
);

/** The page and, while this column's comments are open, the drawer and the comment box. */
function Ready(props: BodyProps & { workspace: ReadyWorkspace }) {
  const { at, near, talking, name, id, workspace, onTalk, goTo } = props;
  const [elements, setElements] = useState<Anchor[]>([]);
  const place = placeIn(workspace.design, at);
  const host: Host = { panel: talking ? 'comments' : 'none', setPanel: (next) => onTalk(next === 'comments'), goTo };
  // The column's comments are read only while they are open.
  const reviewing = useReviewing(workspace, lookedAt(at, place), host, talking);
  return (
    <>
      {!place && <Lacking today={id === 'today'} />}
      {place && near && (
        <Page {...props} screen={place.screen} state={place.state} reviewing={reviewing} elements={setElements} />
      )}
      {talking && (
        <DesignComments
          workspace={workspace}
          reviewing={reviewing}
          on={id === 'today' ? 'On today’s design' : `On ${name}`}
        />
      )}
      {talking && reviewing.writing.draft && (
        <DesignComposer design={workspace.design} reviewing={reviewing} elements={elements} />
      )}
    </>
  );
}

function Body(props: BodyProps) {
  const { workspace, failed } = props;
  if (!workspace) return <Message small>{failed ? 'This could not be opened.' : 'Opening…'}</Message>;
  return <Ready {...props} workspace={workspace} />;
}

function Actions(props: ColumnProps) {
  const { id, name, count, editing, review, onUse, talking, onTalk, workspace } = props;
  const viewer = useReadOnly();
  const what = `Comments on ${name}, ${count} not resolved`;
  return (
    <div className="dr-acts">
      {editing !== undefined && (
        <span className="agent-seg" role="status">
          <span className="live-dot pulse" aria-hidden="true" />
          {editing} editing
        </span>
      )}
      {onUse && (
        <button
          type="button"
          className="btn ghost"
          aria-label={`Make next version: ${name}`}
          disabled={!workspace}
          onClick={(event) => workspace && onUse(workspace.design.versionId, event.currentTarget)}
        >
          Make next version
        </button>
      )}
      <Link className="btn ghost" to={review} aria-label={`Review ${name}`}>
        Review
      </Link>
      <button
        type="button"
        className="btn ghost dr-talk"
        data-talk={id}
        aria-label={what}
        aria-expanded={talking}
        {...tip(viewer ? 'Comments' : 'Comments: open them to pin one on the page')}
        onClick={() => onTalk(!talking)}
      >
        <Icon name="comment" />
        {countLabel(count)}
      </button>
    </div>
  );
}

export function Column(props: ColumnProps) {
  const { id, name, mute, sentence, at, kept, root, talking } = props;
  const { ref: onScreen, seen } = useOnScreen(root);
  const near = useLive(seen, kept, `${at.screen}/${at.state}/${at.viewport.id}`);
  const { ref: sized, width } = useWidth();
  const box = useCallback(
    (element: HTMLDivElement | null) => {
      onScreen(element);
      sized(element);
    },
    [onScreen, sized],
  );
  const heading = `dr-name-${id}`;
  return (
    <article className={talking ? 'dr-col is-talking' : 'dr-col'} aria-labelledby={heading}>
      <div className="dr-top">
        <div className="dr-head">
          <h2 id={heading}>
            {name}
            {mute !== undefined && <span> {mute}</span>}
          </h2>
          <p>{sentence}</p>
          <Actions {...props} />
        </div>
      </div>
      <div
        ref={box}
        className="dr-page"
        data-w={at.viewport.width}
        style={{ aspectRatio: `${at.viewport.width} / ${at.viewport.height}` }}
      >
        <Body {...props} width={width} near={near} />
      </div>
    </article>
  );
}
