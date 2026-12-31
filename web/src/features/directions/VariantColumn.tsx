/* One design in Compare on variants: its name and sentence, what can be done with it, and the live
   page. The one in focus shows its pins. Beside others, a press on a page opens it alone; alone, or once a
   comment is being written, a press on it places the comment. */
import { useCallback, useEffect, useState, type ReactNode } from 'react';
import type { Anchor, Rect } from '../../../frame/protocol.js';
import { tip } from '../../components/HoverLabel.js';
import { Icon } from '../../components/Icon.js';
import { Message } from '../../components/Message.js';
import { anchorsOf, FrameMarks, revealOf, type Marks } from '../design/FrameMarks.js';
import type { Kept } from '../design/kept.js';
import { useLaid } from '../design/laid.js';
import { LiveFrame, type FrameResult } from '../design/LiveFrame.js';
import { replayOf } from '../design/moves.js';
import { PlayRings } from '../design/PlayRings.js';
import { useFrameKey } from '../design/useFrameKey.js';
import type { Play } from '../design/usePlay.js';
import { drawingOf, stateName, type Design, type ScreenDef, type StateDef } from '../design/model.js';
import { useLive, useOnScreen } from '../design/onScreen.js';
import type { Reviewing } from '../design/useReviewing.js';
import type { ReadyWorkspace } from '../design/workspace.js';
import { countLabel } from './model.js';
import type { Variant } from './useVariant.js';

/** The screen, state and look every column is drawn at. */
export interface Shown {
  screen: string;
  state: string | undefined;
  skin: string;
  viewport: Design['file']['viewports'][number];
  profile: string;
}

/** What only the column in focus has. */
export interface Focused {
  reviewing: Reviewing;
  /** The comments', and under the Findings tab the findings' outlines. */
  marks: Marks | undefined;
  /** Elements a comment can name, while one is being written. */
  onElements: (anchors: Anchor[]) => void;
  /** Run opened this data-id, or closed everything. */
  onOpened: (id: string | null) => void;
  /** Its links and moves. */
  play: Play;
  /** Escape pressed in the page while it runs, with nothing open in it. */
  onEscape: (() => void) | undefined;
}

export interface ColumnProps {
  /** `today`, or a direction's id. */
  id: string;
  name: string;
  /** Beside the name: today's version. */
  mute?: string | undefined;
  sentence: string;
  variant: Variant;
  at: Shown;
  /** Comments on this screen not resolved. */
  count: number;
  /** Agents editing it now. */
  editing: string | undefined;
  /** Pick, and Close, for who may. */
  actions: ReactNode;
  focus: Focused | undefined;
  /** It does not change this state; `onFirst` goes to the first it does. `moved`: today's design
      has moved on since it began, so it may not look as today's does. */
  same?: { onFirst: (() => void) | undefined; moved: boolean } | undefined;
  /** The only one on view. */
  alone: boolean;
  run: boolean;
  /** Play is on for it, also while a comment pauses the page. */
  playing: boolean;
  /** While it plays: that the place is not drawn for the one it is viewed as. */
  notDrawn?: string | undefined;
  onFocus: () => void;
  onAlone: () => void;
  kept: Kept;
  root: Element | null;
}

/** The width an element is drawn at, followed as the window changes. */
export function useWidth() {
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

/** The screen and state on view as this design has them; undefined where it lacks one. */
export function placeIn(design: Design | undefined, { screen: id, state }: Pick<Shown, 'screen' | 'state'>) {
  const screen = design?.screens.find((s) => s.id === id);
  const found = state === undefined ? screen?.states[0] : screen?.states.find((s) => s.id === state);
  return screen && found ? { screen, state: found } : undefined;
}

const reasonOf = (result: FrameResult | undefined) => (result?.ok === false ? result.reason : undefined);

/** What only the page in focus is listened to for. */
const heardBy = (focus: Focused | undefined) =>
  focus && {
    onOpened: focus.onOpened,
    onPick: focus.reviewing.writing.pick,
    onElements: focus.reviewing.writing.draft ? focus.onElements : undefined,
    play: focus.play,
    guide: focus.play?.guide.frame,
    onEscape: focus.onEscape,
  };

/** A press on the page opens it alone, unless it runs or a comment is being placed on it. */
const opensAlone = ({ alone, run, focus }: ColumnProps) =>
  !alone && !run && !(focus?.reviewing.pin && focus.reviewing.writing.draft);

/** The page takes no press and no focus of its own. */
const isInert = (props: ColumnProps) => opensAlone(props) || (!props.run && !props.focus?.reviewing.pin);

const selecting = (focus: Focused | undefined) => (comment: string) => {
  const found = focus?.reviewing.mine.find((p) => p.comment.id === comment);
  if (found) focus?.reviewing.select(found);
};

type PageProps = ColumnProps & { workspace: ReadyWorkspace; screen: ScreenDef; state: StateDef; width: number };

/** What is drawn over the page in focus: a flow's rings and the comments' pins. */
function Over(props: {
  focus: Focused | undefined;
  rects: Record<string, Rect[]>;
  scale: number;
  viewport: Shown['viewport'];
}) {
  const { focus, rects, scale, viewport } = props;
  if (!focus) return null;
  return (
    <>
      {focus.play && <PlayRings rings={focus.play.guide.rings} scale={scale} />}
      {focus.marks && (
        <FrameMarks marks={focus.marks} {...{ rects, scale }} {...viewport} onSelect={selecting(focus)} />
      )}
    </>
  );
}

/** The live page and, in focus, its pins. */
function Page(props: PageProps) {
  const { workspace, screen, state, at, width, focus, run, name } = props;
  const [result, setResult] = useState<FrameResult>();
  const [rects, setRects] = useState<Record<string, Rect[]>>({});
  const pin = focus?.reviewing.pin === true;
  const over = useLaid(run && focus !== undefined, screen.id, state.id);
  const drawing = drawingOf(workspace.design, { screen, state, profile: at.profile, skin: at.skin, run, pin, over });
  const scale = width / at.viewport.width;
  const marks = focus?.marks;
  const failed = drawing.ok ? reasonOf(result) : drawing.reason;
  return (
    <>
      {drawing.ok && width > 0 && (
        <LiveFrame
          payload={drawing.payload}
          width={at.viewport.width}
          height={at.viewport.height}
          scale={scale}
          title={`${name}: ${screen.title}, ${stateName(state.id)}, live design`}
          inert={isInert(props)}
          onResult={setResult}
          replay={replayOf(workspace.design, focus?.play, {
            screen,
            state,
            profile: at.profile,
            skin: at.skin,
            run,
            pin,
          })}
          anchors={anchorsOf(marks)}
          reveal={revealOf(marks)}
          onRects={setRects}
          {...heardBy(focus)}
        />
      )}
      {drawing.ok && <Over {...{ focus, rects, scale }} viewport={at.viewport} />}
      {failed !== undefined && (
        <p className="dz-failnote" role="alert">
          {failed}
        </p>
      )}
    </>
  );
}

export const Note = ({ children, action }: { children: ReactNode; action?: ReactNode }) => (
  <div className="vr-note">
    <span>{children}</span>
    {action}
  </div>
);

export function Same({ onFirst, moved }: NonNullable<ColumnProps['same']>) {
  const action = onFirst && (
    <button type="button" className="btn ghost" onClick={onFirst}>
      First difference
    </button>
  );
  return <Note action={action}>{moved ? 'Not changed here' : 'Looks the same here'}</Note>;
}

/** Where a variant lacks the screen on view: it opens alone, with all the screens it has. */
function Missing({ id, alone, onAlone }: ColumnProps) {
  if (id === 'today') return <Note>Not in today’s design</Note>;
  const open = !alone && (
    <button type="button" className="btn ghost" onClick={onAlone}>
      Open all screens
    </button>
  );
  return <Note action={open}>Not in this variant</Note>;
}

/** Why the page is not all there is to see: its variant lacks the screen, or does not change it. */
function Notes(props: ColumnProps) {
  const { variant, at, same } = props;
  const { workspace } = variant;
  if (!workspace) return null;
  return (
    <>
      {!placeIn(workspace.design, at) && <Missing {...props} />}
      {same && <Same {...same} />}
    </>
  );
}

/** In the page's place while the variant's files are not there. */
export function NotOpen({ failed, retry }: Pick<ColumnProps['variant'], 'failed' | 'retry'>) {
  const again = failed && (
    <button type="button" className="btn ghost" onClick={retry}>
      Retry
    </button>
  );
  return (
    <div className="vr-wait">
      <Message small role={failed ? 'alert' : 'status'} actions={again}>
        <p>{failed ? 'This could not be opened.' : 'Opening…'}</p>
      </Message>
    </div>
  );
}

/** The page's box, sized before its frame is there. */
function Box(props: ColumnProps) {
  const { name, at, kept, root, variant, onAlone } = props;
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
  const { workspace } = variant;
  const place = placeIn(workspace?.design, at);
  // As in Review: a new screen starts a new frame, without the last one's result or pins, but for
  // Play, which moves from one into the next.
  const frame = useFrameKey(at.screen, props.playing);
  return (
    <div
      ref={box}
      className={workspace && !place ? 'vr-page is-empty' : 'vr-page'}
      data-w={at.viewport.width}
      style={{ aspectRatio: `${at.viewport.width} / ${at.viewport.height}` }}
    >
      {!workspace && <NotOpen {...variant} />}
      {workspace && place && near && <Page key={frame} {...props} workspace={workspace} {...place} width={width} />}
      {opensAlone(props) && (
        <button
          type="button"
          className="vr-open"
          tabIndex={-1}
          aria-label={`Open ${name}`}
          {...tip(`Open ${name}`)}
          onClick={onAlone}
        />
      )}
    </div>
  );
}

type FrameProps = Pick<
  ColumnProps,
  'id' | 'name' | 'mute' | 'sentence' | 'editing' | 'count' | 'actions' | 'alone' | 'onFocus' | 'onAlone'
> & {
  focused: boolean;
  /** Said after the name. */
  notDrawn?: string | undefined;
  /** What it says and draws under its sentence. */
  children: ReactNode;
};

/** A design's column: its name and sentence, what can be done with it, then what is drawn. */
export function ColumnFrame(props: FrameProps) {
  const { id, name, mute, sentence, editing, count, actions, focused, alone, onFocus, onAlone, children } = props;
  const said = [mute, props.notDrawn].filter((word) => word !== undefined).join(' · ');
  const heading = `vr-name-${id}`;
  return (
    <article className={focused && !alone ? 'vr-col is-focus' : 'vr-col'} aria-labelledby={heading}>
      <div className="vr-top">
        <h2 id={heading}>
          {alone ? (
            name
          ) : (
            <button type="button" className="vr-name" {...tip('Open')} onClick={onAlone}>
              {name}
            </button>
          )}
          {said !== '' && <span> {said}</span>}
        </h2>
        <div className="vr-acts">
          {!alone && (
            <button type="button" className="btn ghost" aria-label={`Open ${name}`} onClick={onAlone}>
              Open
            </button>
          )}
          {actions}
          <button
            type="button"
            className="btn ghost"
            aria-label={`Comments on ${name}: ${count}`}
            aria-pressed={focused}
            onClick={onFocus}
          >
            <Icon name="comment" />
            {countLabel(count)}
          </button>
        </div>
      </div>
      <div className="vr-line">
        <p>{sentence}</p>
        {editing !== undefined && (
          <span className="vr-editing" role="status">
            <span className="live-dot pulse" aria-hidden="true" />
            {editing} editing
          </span>
        )}
      </div>
      {children}
    </article>
  );
}

export function VariantColumn(props: ColumnProps) {
  return (
    <ColumnFrame {...props} focused={props.focus !== undefined}>
      <Notes {...props} />
      <Box {...props} />
    </ColumnFrame>
  );
}
