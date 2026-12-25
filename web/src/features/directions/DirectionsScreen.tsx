/* The Directions screen: today's design, then the open directions, each drawn live at the same
   screen, state, skin and size. */
import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useProjectRole } from '../../app/account.js';
import type { People } from '../../app/people.js';
import { Icon } from '../../components/Icon.js';
import { tip } from '../../components/HoverLabel.js';
import { useKept, type Kept } from '../design/kept.js';
import { useBoardZoom, type BoardZoom } from '../design/useBoardZoom.js';
import { useReviewKeys } from '../review/useReviewKeys.js';
import { DesignTop } from '../design/DesignTop.js';
import { useDesignReview } from '../design/reviewData.js';
import { isUnfixed } from '../design/places.js';
import { carried, screenPath } from '../design/view.js';
import { versionLabel } from '../design/versions.js';
import type { ReadyWorkspace } from '../design/workspace.js';
import { ClosedPanel } from './ClosedPanel.js';
import { Column, type ColumnProps, type Shown } from './Column.js';
import { CopyLine } from './CopyLine.js';
import { useDirectionFiles, useDirections, type Direction } from './data.js';
import { DirectionsDock } from './DirectionsDock.js';
import { DirectionsRail } from './DirectionsRail.js';
import { useStageChrome } from '../design/useStageChrome.js';
import type { Design } from '../design/model.js';
import { columnWorkspace, directionAnswer, nextName, statesOf, unresolved } from './model.js';
import { useDirectionsView, type DirectionsView } from './useDirectionsView.js';
import { UseDialog, type Asked } from './UseDialog.js';

/** What every column shares. */
type Common = Pick<ColumnProps, 'at' | 'kept' | 'root' | 'goTo'> & {
  project: string;
  view: DirectionsView;
  /** The link to a design's Review, at the same place. */
  review: (screen: string, direction?: string) => string;
};

const talkOf = (view: DirectionsView, id: string) => ({
  talking: view.talk === id,
  onTalk: (open: boolean) => view.setTalk(open ? id : undefined),
});

function TodayColumn({ workspace, common }: { workspace: ReadyWorkspace; common: Common }) {
  const review = useDesignReview(workspace.project).data;
  const count = review?.comments.filter((c) => isUnfixed(c) || c.status === 'fixed').length ?? 0;
  const editing = workspace.answer.editing[0]?.agent;
  return (
    <Column
      {...common}
      {...talkOf(common.view, 'today')}
      id="today"
      name="Today’s design"
      mute={versionLabel(workspace.answer.versions, workspace.version)}
      sentence="What everyone sees now."
      workspace={workspace}
      failed={false}
      count={count}
      editing={editing}
      review={common.review(common.at.screen)}
    />
  );
}

/** A direction's files at its head, as a column reads them. */
function useColumnDesign(project: string, direction: Direction, today: ReadyWorkspace, people: People | undefined) {
  const files = useDirectionFiles(project, direction.id, direction.head.id);
  const parsed = files.data?.parsed;
  const design = parsed?.ok ? parsed.design : undefined;
  const answer = useMemo(() => directionAnswer(today.answer, direction, people), [today.answer, direction, people]);
  return {
    design,
    workspace: design && columnWorkspace(project, answer, design, direction),
    failed: parsed?.ok === false || (files.isError && !files.data),
  };
}

/** The screen a column's Review opens: the one on view, else the direction's entry screen. */
const screenIn = (design: Design | undefined, screen: string) =>
  !design || design.screens.some((s) => s.id === screen) ? screen : design.file.entry;

function DirectionColumn(props: {
  direction: Direction;
  people: People | undefined;
  today: ReadyWorkspace;
  common: Common;
  onUse: ((direction: Direction, head: string, from: Element) => void) | undefined;
}) {
  const { direction, people, today, common, onUse } = props;
  const { design, workspace, failed } = useColumnDesign(common.project, direction, today, people);
  return (
    <Column
      {...common}
      {...talkOf(common.view, direction.id)}
      id={direction.id}
      name={direction.name}
      sentence={direction.sentence}
      workspace={workspace}
      failed={failed}
      count={unresolved(direction)}
      editing={direction.editing[0]?.agent}
      review={common.review(screenIn(design, common.at.screen), direction.id)}
      onUse={onUse && ((head, from) => onUse(direction, head, from))}
    />
  );
}

/** On a tablet any two, on a phone any one. */
function Switcher({ view, names }: { view: DirectionsView; names: { id: string; name: string }[] }) {
  return (
    <div className="dr-switch" role="group" aria-label={view.size === 'phone' ? 'Design shown' : 'Designs shown'}>
      {names.map(({ id, name }) => (
        <button key={id} type="button" aria-pressed={view.shown.includes(id)} onClick={() => view.show(id)}>
          {name}
        </button>
      ))}
    </div>
  );
}

/** How the columns sit: a grid at a desktop size, one row at a phone's, scaled so that rows fit
    the window's height. */
function layoutOf(view: DirectionsView) {
  const items = view.shown.length;
  const { width, height } = view.look.viewport;
  const tall = height > width;
  const across = view.size !== 'desktop' || tall ? items : items === 1 ? 1 : items <= 4 ? 2 : 3;
  return {
    '--n': across,
    '--rows': Math.ceil(items / across),
    '--ratio': width / height,
  } as React.CSSProperties;
}

function Stepper({ view }: { view: DirectionsView }) {
  if (view.screens.length < 2) return null;
  return (
    <nav className="rv-loop dr-step" aria-label="Screen">
      <button
        type="button"
        className="icon-btn"
        aria-label="Previous screen"
        {...tip('Previous screen (k or ←)')}
        onClick={() => view.step(-1)}
      >
        <Icon name="prev" />
      </button>
      <span className="pos dz-pos">
        {view.index + 1} / {view.screens.length}
      </span>
      <button
        type="button"
        className="icon-btn"
        aria-label="Next screen"
        {...tip('Next screen (j or →)')}
        onClick={() => view.step(1)}
      >
        <Icon name="next" />
      </button>
    </nav>
  );
}

interface LoadedProps {
  workspace: ReadyWorkspace;
  directions: Direction[];
  people: People | undefined;
  known: boolean;
}

function useCommon(workspace: ReadyWorkspace, view: DirectionsView, kept: Kept, root: Element | null): Common {
  const { project } = workspace;
  const { skin, viewport, profile } = view.look;
  const at: Shown = { screen: view.screen.id, state: view.state, skin: skin.id, viewport, profile: profile.id };
  const review = (screen: string, direction?: string) =>
    screenPath(project, screen) +
    carried(view.params, {
      version: undefined,
      direction,
      state: view.state,
      skin: skin.id,
      vp: viewport.id,
    });
  return { project, view, at, kept, root, review, goTo: (screen, change) => view.go(screen, change) };
}

/** What the path says of each screen, once there is a direction to differ. */
function choicesOf(view: DirectionsView, open: Direction[]) {
  const said = (id: string) => (open.some((d) => d.differs.includes(id)) ? 'differs' : 'no change');
  return {
    current: view.screen.id,
    list: view.screens.map((s) => ({ ...s, absent: open.length === 0 ? undefined : said(s.id) })),
    onPick: view.go,
  };
}

/** No direction is open: what to say to an agent, and the closed ones. */
function NoneYet({ screen, closed, onClosed }: { screen: string; closed: number; onClosed: () => void }) {
  return (
    <div className="dr-ask">
      <p>{closed > 0 ? 'No open directions' : 'No directions yet'}. Ask your agent:</p>
      <CopyLine words={`Show me three directions for ${screen}.`} />
      {closed > 0 && (
        <button type="button" className="btn ghost" onClick={onClosed}>
          Closed {closed}
        </button>
      )}
    </div>
  );
}

interface GridProps extends Pick<LoadedProps, 'workspace' | 'people'> {
  open: Direction[];
  common: Common;
  onUse: ((direction: Direction, head: string, from: Element) => void) | undefined;
}

/** Today's design and the open directions on view. */
function Grid({ workspace, people, open, common, onUse }: GridProps) {
  const { view } = common;
  const names = [{ id: 'today', name: 'Today’s design' }, ...open];
  return (
    <>
      {view.shown.length < names.length && <Switcher view={view} names={names} />}
      <div
        className={view.look.viewport.height > view.look.viewport.width ? 'dr-cols is-tall' : 'dr-cols'}
        style={layoutOf(view)}
      >
        {view.shown.includes('today') && <TodayColumn workspace={workspace} common={common} />}
        {open
          .filter((d) => view.shown.includes(d.id))
          .map((direction) => (
            <DirectionColumn key={direction.id} {...{ direction, people, common, onUse }} today={workspace} />
          ))}
      </div>
    </>
  );
}

/** The closed list and the use dialog: what opens over the screen. */
function useOverlays({ workspace, people }: LoadedProps, common: Common, open: Direction[], closed: Direction[]) {
  const { project, answer } = workspace;
  const { view } = common;
  const navigate = useNavigate();
  const admin = useProjectRole() === 'admin';
  const [showClosed, setShowClosed] = useState(false);
  const [asked, setAsked] = useState<Asked>();
  const openClosed = () => {
    view.setTalk(undefined);
    setShowClosed(true);
  };
  useReviewKeys({ Escape: () => view.talk !== undefined && view.setTalk(undefined) });
  const onUse = admin
    ? (direction: Direction, head: string, from: Element) => setAsked({ direction, head, from })
    : undefined;
  const overlays = (
    <>
      {showClosed && (
        <ClosedPanel
          project={project}
          closed={closed}
          people={people}
          admin={admin}
          review={(d) => common.review(view.screen.id, d.id)}
          onClose={() => setShowClosed(false)}
        />
      )}
      {asked && (
        <UseDialog
          project={project}
          asked={asked}
          others={open.filter((d) => d.id !== asked.direction.id)}
          next={nextName(answer.versions)}
          onClose={() => setAsked(undefined)}
          onUsed={() =>
            void navigate(
              screenPath(project, view.screen.id) +
                carried(view.params, { version: undefined, direction: undefined, state: view.state }),
            )
          }
        />
      )}
    </>
  );
  return { overlays, openClosed, onUse, admin, showClosed };
}

interface ContentProps extends GridProps {
  known: boolean;
  closed: number;
  onClosed: () => void;
}

function Content({ known, closed, onClosed, ...grid }: ContentProps) {
  if (!known)
    return (
      <p className="dr-note" role="status">
        Opening the directions
      </p>
    );
  if (grid.open.length === 0)
    return <NoneYet screen={grid.common.view.screen.title} closed={closed} onClosed={onClosed} />;
  return <Grid {...grid} />;
}

const COLUMN_BOARDS = { stage: '.dr-main', boxes: '.dr-page' };

/** A free zoom and 1:1 give the columns a width of their own (`--zoom` times the page's); Width
    shares the screen's among them. */
function zoomed(view: DirectionsView, zoom: BoardZoom) {
  const factor = zoom.free ?? (zoom.size === 'actual' ? 1 : undefined);
  const sized = factor === undefined ? (zoom.size === 'width' ? ' is-wide' : '') : ' is-zoomed';
  const style = { '--zoom': factor, '--vw': view.look.viewport.width } as React.CSSProperties;
  return { sized, style };
}

const mainClass = (view: DirectionsView, side: boolean, rail: boolean) =>
  `rv-main dr-main is-${view.size}${side ? ' has-side' : ''}${rail ? ' has-rail' : ''}`;

const item = (closed: number, onClick: () => void) => ({ label: `Closed directions (${closed})`, onClick });

function Loaded(props: LoadedProps) {
  const { workspace, directions, people, known } = props;
  const { design, answer } = workspace;
  const open = useMemo(() => directions.filter((d) => d.state === 'open'), [directions]);
  const closed = directions.filter((d) => d.state !== 'open');
  const view = useDirectionsView({ answer, design, open, known });
  const kept = useKept(4);
  const [root, setRoot] = useState<Element | null>(null);
  const common = useCommon(workspace, view, kept, root);
  const { overlays, openClosed, onUse, admin, showClosed } = useOverlays(props, common, open, closed);
  const none = known && open.length === 0;
  const side = view.talk !== undefined || showClosed;
  const more = closed.length > 0 ? [item(closed.length, openClosed)] : undefined;
  const zoom = useBoardZoom(`${view.screen.id}/${view.look.viewport.id}`, COLUMN_BOARDS);
  const { sized, style } = zoomed(view, zoom);
  const chrome = useStageChrome();
  return (
    <>
      <DesignTop workspace={workspace} view="directions" screens={choicesOf(view, open)} more={more}>
        {none ? <span /> : <Stepper view={view} />}
      </DesignTop>
      <main
        id="design-main"
        ref={(element) => {
          setRoot(element);
          zoom.rootRef(element);
        }}
        className={mainClass(view, side, known && !none && chrome.rail) + sized}
        style={style}
      >
        <h1 className="sr-only">{`${answer.project.name}: directions for ${view.screen.title}`}</h1>
        <Content {...{ workspace, people, known, open, common, onUse }} closed={closed.length} onClosed={openClosed} />
      </main>
      {known && !none && (
        <>
          {chrome.rail && (
            <DirectionsRail
              {...{ view, design, admin }}
              states={statesOf([design], view.screen.id)}
              closed={closed.length}
              onClosed={openClosed}
              open={chrome.sheet}
              onClose={chrome.closeSheet}
            />
          )}
          <DirectionsDock {...{ workspace, view, zoom, chrome }} />
        </>
      )}
      {overlays}
    </>
  );
}

export function DirectionsScreen({ workspace }: { workspace: ReadyWorkspace }) {
  const { data } = useDirections(workspace.project);
  return (
    <Loaded
      workspace={workspace}
      directions={data?.directions ?? []}
      people={data?.people}
      known={data !== undefined}
    />
  );
}
