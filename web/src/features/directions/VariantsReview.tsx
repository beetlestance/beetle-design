/* Review with Compare on variants: the screens at the left, today's design and the variants at the
   state on view, and the comments of the one in focus at the right. */
import { screenUnder } from '../design/model.js';
import { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import type { Anchor } from '../../../frame/protocol.js';
import { useProjectRole } from '../../app/account.js';
import type { People } from '../../app/people.js';
import { Banner } from '../../components/Banner.js';
import { DesignTalk } from '../design/DesignTalk.js';
import { DesignTop } from '../design/DesignTop.js';
import type { Marks } from '../design/FrameMarks.js';
import type { ScreenDef, StateDef } from '../design/model.js';
import { useCheckHere, type CheckedHere } from '../design/useChecks.js';
import { openHere, useReviewing, type Looked, type Reviewing } from '../design/useReviewing.js';
import { useBoardZoom } from '../design/useBoardZoom.js';
import { useStageChrome, type StageChrome } from '../design/useStageChrome.js';
import { carried, screenPath, withQuery } from '../design/view.js';
import { FullPill, usePlayKeys } from '../design/PlayControls.js';
import { useReplayKey } from './useReplayKey.js';
import { usePlay, type Play } from '../design/usePlay.js';
import type { ReadyWorkspace } from '../design/workspace.js';
import { useReviewKeys } from '../review/useReviewKeys.js';
import { designsOf, firstDiffering, looksOfVariant } from './compared.js';
import type { Direction } from './data.js';
import { columnWorkspace, directionAnswer, movedOn, nextName } from './model.js';
import { PicksBar } from './PicksBar.js';
import { PicksDialog, type Asked } from './PicksDialog.js';
import { usePicks, type Picking } from './usePicks.js';
import { useVariant } from './useVariant.js';
import { TODAY, type VariantsView } from './useVariantsView.js';
import { useLaid } from '../design/laid.js';
import { placeIn, useWidth, type ColumnProps, type Shown } from './VariantColumn.js';
import { VariantsBar } from './VariantsBar.js';
import { VariantsBoard } from './VariantsBoard.js';
import { VariantsOverlay } from './VariantsOverlay.js';
import { VariantsPanels } from './VariantsPanels.js';
import { VariantsRail } from './VariantsRail.js';
import type { Choice } from '../../components/screenRows.js';

interface Props {
  workspace: ReadyWorkspace;
  view: VariantsView;
  directions: Direction[];
  people: People | undefined;
}

const NONE: ScreenDef = { id: '', title: '', profiles: [], states: [] };
const NO_STATE: StateDef = { id: '', open: null };

/** The pages of the board, or the one page area of Swipe and Difference. */
const VARIANT_BOARDS = { stage: '.vr-main', boxes: ':is(.vr-page[data-w], .dz-fw)' };

/** What is on view, as the comments are told it; a design that lacks the screen has no state. */
function lookedAt(design: ReadyWorkspace['design'], at: Shown, run: boolean, play: Play | undefined): Looked {
  const look = { skin: { id: at.skin }, viewport: { id: at.viewport.id }, profile: { id: at.profile } };
  const lacking = { screen: { ...NONE, id: at.screen }, state: NO_STATE };
  return { ...(placeIn(design, at) ?? lacking), run, look, play };
}

/** Play in the variant in focus: its links, its flows and its last move. */
function useVariantPlay({ workspace, view }: Props, design: ReadyWorkspace['design'], at: Shown) {
  const state = placeIn(design, at)?.state.id ?? at.state ?? '';
  const over = useLaid(view.run, at.screen, state);
  const play = usePlay({
    design,
    here: { screen: at.screen, state, over },
    run: view.run,
    onState: (id) => view.go(at.screen, id),
    path: (place, named) => {
      const next = { state: place.state.id, comment: undefined, finding: undefined, ...named };
      // From the address itself, as `view.go` does.
      const query = withQuery(new URLSearchParams(window.location.search), next).toString();
      return `${screenPath(workspace.project, place.screen.id)}?${query}`;
    },
  });
  usePlayKeys(play, view.run);
  useReplayKey(play, view.run);
  return play;
}

/** The state on view, and the look everything is drawn in. */
function shownOf({ view }: Props, screen: string): Shown {
  const { skin, viewport, profile } = view.look;
  return { screen, state: view.state, skin: skin.id, viewport, profile: profile.id };
}

/** The variant in focus, reviewed: its files, comments and checks. Until its files have arrived,
    today's design stands in, so that its comments can be read. */
function useFocused(props: Props) {
  const { workspace, view, people } = props;
  const { direction } = view;
  const variant = useVariant(workspace, direction, people);
  const reviewed =
    variant.workspace ??
    columnWorkspace(
      workspace.project,
      directionAnswer(workspace.answer, direction as Direction, people),
      workspace.design,
      direction,
    );
  const at = shownOf(props, view.screen?.id ?? '');
  const play = useVariantPlay(props, reviewed.design, at);
  // Over another, a page takes no pins, as when it runs.
  const looked = lookedAt(reviewed.design, at, view.run || view.overlay !== undefined, view.overlay ? undefined : play);
  const reviewing = useReviewing(reviewed, looked);
  const { screen, state } = looked;
  // A variant has no Screen side, so its state lists everything found on it.
  const here = { screen, state, profile: at.profile, skin: at.skin };
  const checked = useCheckHere(reviewed, here, at.viewport, false);
  const drawn = variant.workspace !== undefined && placeIn(reviewed.design, at) !== undefined;
  return { variant, reviewed, at, looked, reviewing, checked, drawn, play };
}

type InFocus = ReturnType<typeof useFocused>;

/** The comments' pins and, under the Findings tab, the findings' outlines. */
function marksOf({ marks, panel, finding }: Reviewing, { findings }: CheckedHere): Marks | undefined {
  if (!marks || panel !== 'checks') return marks;
  const found = findings.map((f) => ({ anchors: f.anchors, severity: f.severity, selected: f.key === finding }));
  return { ...marks, found };
}

/** `a` goes to the foot's Approve, which says why it is off here. */
function pointAtApprove({ panel, setPanel }: Reviewing) {
  if (panel !== 'comments' && panel !== 'checks') setPanel('comments');
  // Once the panel is on the page.
  setTimeout(() => document.querySelector<HTMLElement>('.ap-foot .is-approve')?.focus(), 50);
}

/** Comments, findings, Play and Escape. */
function useKeys(view: VariantsView, reviewing: Reviewing, escape: () => void) {
  useReviewKeys({
    t: () => reviewing.setPanel(reviewing.panel === 'comments' ? 'none' : 'comments'),
    h: () => reviewing.setPanel(reviewing.panel === 'checks' ? 'none' : 'checks'),
    c: view.overlay ? undefined : reviewing.newComment,
    r: view.overlay ? undefined : view.run ? view.stopPlay : view.play,
    a: () => pointAtApprove(reviewing),
    Escape: escape,
  });
}

/** What Escape leaves, the innermost first: full screen, Play, one alone or one over another, then
    Compare. */
const escapeOf = (view: VariantsView, play: Play) => () => {
  if (play.full) return play.setFull(false);
  if (view.run) return view.stopPlay();
  if (view.alone || view.overlay) return view.all();
  view.stop();
};

/** The zoom of the pages, one scale for all. Fit is the board's own layout; zoomed, `page` is the
    width each is drawn at. */
function useVariantZoom(view: VariantsView, at: Shown) {
  const zoom = useBoardZoom(`${at.screen}/${at.viewport.id}`, VARIANT_BOARDS);
  useReviewKeys(zoom.keys);
  const { ref, width } = useWidth();
  const stageRef = useCallback(
    (element: HTMLElement | null) => {
      ref(element);
      zoom.rootRef(element);
    },
    [ref, zoom.rootRef],
  );
  // A column's padding stands beside its page.
  const wide = (width - 16) / at.viewport.width;
  const drawn = () => Math.round(at.viewport.width * zoom.scaleOf({ scale: 1, wide: Math.max(0.05, wide) }));
  const page = zoom.panned && !view.overlay ? drawn() : undefined;
  return { zoom, stageRef, page };
}

type Sized = ReturnType<typeof useVariantZoom>;

/** What a variant's page says where it does not change the state, and the way to the first it
    does. */
function sameAt({ workspace, view }: Props, at: Shown, id: string): ColumnProps['same'] {
  const direction = view.open.find((d) => d.id === id);
  if (!direction || looksOfVariant(view.compared, direction, at.screen, at.state) !== 'same') return undefined;
  const designs = designsOf(workspace.design, view.compared, [direction]);
  const first = firstDiffering(view.compared, [direction], { screens: view.screens, designs, from: at.screen });
  const moved = movedOn(direction, workspace.version.id);
  return { moved, onFirst: first && (() => view.go(first.screen, first.state)) };
}

/** The stage's classes; full screen keeps only the surround. */
const classOf = (chrome: StageChrome, { full }: Play, talk: boolean) =>
  full ? `surround-${chrome.prefs.surround} is-full` : chrome.classOf(talk, false);

function Stage(props: Props & { focused: InFocus; chrome: StageChrome; picking: Picking; sized: Sized }) {
  const { workspace, view, directions, people, focused, chrome, picking, sized } = props;
  const { at, looked, reviewing, checked } = focused;
  const [elements, setElements] = useState<Anchor[]>([]);
  const [root, setRoot] = useState<Element | null>(null);
  const stageRef = useCallback(
    (element: HTMLElement | null) => {
      setRoot(element);
      sized.stageRef(element);
    },
    [sized.stageRef],
  );
  const opened = (id: string | null) => {
    const { screen, state } = looked;
    const match = id === null ? screen.states.find((s) => s.open === null) : screen.states.find((s) => s.open === id);
    if (match && match.id !== state.id) view.go(screen.id, match.id);
  };
  const { play } = focused;
  const onEscape = view.run ? escapeOf(view, play) : undefined;
  const marks = marksOf(reviewing, checked);
  const focus = { reviewing, marks, onElements: setElements, onOpened: opened, play, onEscape };
  // A comment half written belongs to the one that was in focus.
  const moving: VariantsView = {
    ...view,
    onFocus: (id) => {
      if (id !== view.focus) reviewing.close();
      view.onFocus(id);
    },
    show: (id) => {
      if (id !== view.focus) reviewing.close();
      view.show(id);
    },
  };
  const writing = reviewing.writing.draft !== undefined;
  const { focus: inFocus, hold } = view;
  useEffect(() => {
    if (writing && inFocus !== TODAY) hold(inFocus);
  }, [writing, inFocus, hold]);
  const title = view.screen?.title ?? '';
  return (
    <>
      <main
        id="design-main"
        ref={stageRef}
        className={`rv-main dz-stage vr-main ${classOf(chrome, play, reviewing.panel !== 'none')}`}
      >
        <h1 className="sr-only">{`${workspace.answer.project.name}: variants of ${title}`}</h1>
        {view.overlay && view.against ? (
          <VariantsOverlay
            {...{ workspace, at, people }}
            zoom={sized.zoom}
            way={view.overlay}
            direction={view.against}
            same={sameAt(props, at, view.against.id)}
          />
        ) : (
          <VariantsBoard
            {...{ at, people, focus, root, picking }}
            today={workspace}
            view={moving}
            closed={directions.filter((d) => d.state !== 'open')}
            page={play.full ? undefined : sized.page}
            sameAt={(id) => sameAt(props, at, id)}
          />
        )}
      </main>
      {!play.full && (
        <VariantsPanels
          {...{ reviewing, checked, elements }}
          workspace={focused.reviewed}
          drawn={focused.drawn}
          name={view.direction?.name ?? 'Today’s design'}
          alone={view.alone}
          place={{ screen: title, state: at.state }}
        />
      )}
    </>
  );
}

/** The picks, said, and what making the next version from them asks first. */
function useMaking({ workspace, view, directions }: Props) {
  const { project, answer, design } = workspace;
  const picking = usePicks(project, directions);
  const navigate = useNavigate();
  const admin = useProjectRole() === 'admin';
  const [asked, setAsked] = useState<Asked>();
  const variants = new Map(view.open.map((d) => [d.id, d.name]));
  const titleOf = (id: string) => view.screens.find((s) => s.id === id)?.title ?? id;
  const said = Object.entries(picking.picks).map(([screen, id]) => ({
    screen,
    said: `${titleOf(screen)} · ${variants.get(id)}`,
  }));
  const onMake = (from: Element) => {
    const { picks } = picking;
    const heads = view.open.filter((d) => Object.values(picks).includes(d.id)).map((d) => [d.id, d.head.id]);
    setAsked({ request: { base: answer.head.id, picks, heads: Object.fromEntries(heads) }, from });
  };
  const made = () => {
    picking.clear();
    const kept = carried(view.params, { version: undefined, state: view.params.get('state') ?? undefined });
    void navigate(screenPath(project, view.screen?.id ?? screenUnder(design).id) + kept);
  };
  const bar = admin && said.length > 0 && <PicksBar picks={said} onRemove={picking.remove} onMake={onMake} />;
  const dialog = asked && (
    <PicksDialog
      {...{ project, asked, variants, titleOf }}
      next={nextName(answer.versions)}
      onMade={made}
      onClose={() => setAsked(undefined)}
    />
  );
  return { picking, bar, dialog };
}

export function VariantsReview(props: Props) {
  const { workspace, view, directions } = props;
  const focused = useFocused(props);
  const { at, reviewing, checked, variant } = focused;
  const chrome = useStageChrome();
  const sized = useVariantZoom(view, at);
  const { picking, bar, dialog } = useMaking(props);
  const { play } = focused;
  useKeys(view, reviewing, escapeOf(view, play));
  const [choice, setChoice] = useState<Choice>('changed');
  const { direction } = view;
  const top = (
    <DesignTop
      workspace={workspace}
      view="review"
      screen={at.screen}
      at={{ key: `${at.screen}/${at.state}`, skin: at.skin, viewport: at.viewport.id }}
      screens={{ current: at.screen, list: view.screens, onPick: (id) => view.go(id) }}
    >
      <DesignTalk
        {...{ reviewing, checked }}
        counts={{ open: openHere(reviewing), findings: checked.findings.length }}
      />
    </DesignTop>
  );
  return (
    <>
      {!play.full && top}
      <Stage {...props} {...{ focused, chrome, picking, sized }} />
      {play.full ? (
        <FullPill play={play} />
      ) : (
        <>
          {chrome.shown && (
            <VariantsRail
              {...{ workspace, view, directions, reviewing }}
              variant={view.focus === TODAY ? undefined : variant.workspace?.design}
              played={variant.workspace}
              current={at.state}
              playing={view.run ? play : undefined}
              picked={Object.keys(picking.picks)}
              choice={choice}
              onChoice={setChoice}
            />
          )}
          <VariantsBar
            {...{ workspace, view, chrome, reviewing, play }}
            zoom={sized.zoom}
            viewport={at.viewport.id}
            picks={bar}
          />
        </>
      )}
      {dialog}
      {view.closed && direction && (
        <Banner tone="info">{`“${direction.name}” is ${direction.state} · read only.`}</Banner>
      )}
    </>
  );
}
