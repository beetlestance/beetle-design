/* Review with Compare on variants: the screens at the left, today's design and the variants at the
   state on view, and the comments of the one in focus at the right. */
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import type { Anchor } from '../../../frame/protocol.js';
import { useProjectRole } from '../../app/account.js';
import type { People } from '../../app/people.js';
import { Banner } from '../../components/Banner.js';
import { PanelButton } from '../../components/DockParts.js';
import { CompareButton } from '../design/CompareButton.js';
import { DesignDock } from '../design/DesignDock.js';
import { DesignTalk } from '../design/DesignTalk.js';
import { DesignTop } from '../design/DesignTop.js';
import { Run, SizeChoices } from '../design/DesignControls.js';
import type { Marks } from '../design/FrameMarks.js';
import type { ScreenDef, StateDef } from '../design/model.js';
import { useCheckHere, type CheckedHere } from '../design/useChecks.js';
import { useReviewing, type Looked, type Reviewing } from '../design/useReviewing.js';
import { useStageChrome, type StageChrome } from '../design/useStageChrome.js';
import { carried, screenPath } from '../design/view.js';
import type { ReadyWorkspace } from '../design/workspace.js';
import { useReviewKeys } from '../review/useReviewKeys.js';
import type { Direction } from './data.js';
import { columnWorkspace, defaultStateOf, directionAnswer, nextName, statesOf } from './model.js';
import { PicksBar } from './PicksBar.js';
import { PicksDialog, type Asked } from './PicksDialog.js';
import { usePicks, type Picking } from './usePicks.js';
import { useVariant } from './useVariant.js';
import { TODAY, type VariantsView } from './useVariantsView.js';
import { placeIn, type Shown } from './VariantColumn.js';
import { VariantsBoard } from './VariantsBoard.js';
import { VariantsPanels } from './VariantsPanels.js';
import { VariantsRail } from './VariantsRail.js';

interface Props {
  workspace: ReadyWorkspace;
  view: VariantsView;
  directions: Direction[];
  people: People | undefined;
}

const NONE: ScreenDef = { id: '', title: '', profiles: [], states: [] };
const NO_STATE: StateDef = { id: '', open: null };

/** What is on view, as the comments are told it; a design that lacks the screen has no state. */
function lookedAt(design: ReadyWorkspace['design'], at: Shown, run: boolean): Looked {
  const look = { skin: { id: at.skin }, viewport: { id: at.viewport.id }, profile: { id: at.profile } };
  const lacking = { screen: { ...NONE, id: at.screen }, state: NO_STATE };
  return { ...(placeIn(design, at) ?? lacking), run, look };
}

/** The state on view: the link's, else the screen's own default. */
function shownOf({ workspace, view }: Props, id: string, variant: ReadyWorkspace['design'] | undefined): Shown {
  const own = workspace.design.screens.find((s) => s.id === id);
  const first = own ? defaultStateOf(own) : statesOf([variant], id)[0];
  const { skin, viewport, profile } = view.look;
  const state = view.params.get('state') ?? first?.id;
  return { screen: id, state, skin: skin.id, viewport, profile: profile.id };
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
  const at = shownOf(props, view.screen?.id ?? '', variant.workspace?.design);
  const looked = lookedAt(reviewed.design, at, view.run);
  const reviewing = useReviewing(reviewed, looked);
  const { screen, state } = looked;
  const checked = useCheckHere(reviewed, { screen, state, profile: at.profile, skin: at.skin }, at.viewport);
  const drawn = variant.workspace !== undefined && placeIn(reviewed.design, at) !== undefined;
  return { variant, reviewed, at, looked, reviewing, checked, drawn };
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

/** Comments, findings, and what Escape leaves: Run, one alone, then Compare. */
function useKeys(view: VariantsView, reviewing: Reviewing) {
  useReviewKeys({
    t: () => reviewing.setPanel(reviewing.panel === 'comments' ? 'none' : 'comments'),
    h: () => reviewing.setPanel(reviewing.panel === 'checks' ? 'none' : 'checks'),
    c: reviewing.newComment,
    a: () => pointAtApprove(reviewing),
    Escape: () => {
      if (view.run) return view.change({ run: undefined });
      if (view.alone) return view.all();
      view.stop();
    },
  });
}

function Stage(props: Props & { focused: InFocus; chrome: StageChrome; picking: Picking }) {
  const { workspace, view, directions, people, focused, chrome, picking } = props;
  const { at, looked, reviewing, checked } = focused;
  const [elements, setElements] = useState<Anchor[]>([]);
  const [root, setRoot] = useState<Element | null>(null);
  const opened = (id: string | null) => {
    const { screen, state } = looked;
    const match = id === null ? screen.states.find((s) => s.open === null) : screen.states.find((s) => s.open === id);
    if (match && match.id !== state.id) view.go(screen.id, match.id);
  };
  const focus = { reviewing, marks: marksOf(reviewing, checked), onElements: setElements, onOpened: opened };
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
  const title = view.screen?.title ?? '';
  return (
    <>
      <main
        id="design-main"
        ref={setRoot}
        className={`rv-main dz-stage vr-main ${chrome.classOf(reviewing.panel !== 'none', false)}`}
      >
        <h1 className="sr-only">{`${workspace.answer.project.name}: variants of ${title}`}</h1>
        <VariantsBoard
          {...{ at, people, focus, root, picking }}
          today={workspace}
          view={moving}
          closed={directions.filter((d) => d.state !== 'open')}
        />
      </main>
      <VariantsPanels
        {...{ reviewing, checked, elements }}
        workspace={focused.reviewed}
        drawn={focused.drawn}
        name={view.direction?.name ?? 'Today’s design'}
        place={{ screen: title, state: at.state }}
      />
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
    void navigate(screenPath(project, view.screen?.id ?? design.file.entry) + kept);
  };
  const bar = admin && said.length > 0 && <PicksBar picks={said} onRemove={picking.remove} onMake={onMake} />;
  const dialog = asked && (
    <PicksDialog
      {...{ project, asked, variants, titleOf }}
      unpicked={view.screens
        .map((s) => s.id)
        .filter((id) => !asked.request.picks[id] && view.open.some((d) => d.differs.includes(id)))}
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
  const { picking, bar, dialog } = useMaking(props);
  useKeys(view, reviewing);
  const { direction } = view;
  return (
    <>
      <DesignTop
        workspace={workspace}
        view="review"
        screen={at.screen}
        at={{ key: `${at.screen}/${at.state}`, skin: at.skin, viewport: at.viewport.id }}
        screens={{ current: at.screen, list: view.screens, onPick: (id) => view.go(id) }}
      >
        <DesignTalk {...{ reviewing, checked }} broke={0} />
      </DesignTop>
      <Stage {...props} focused={focused} chrome={chrome} picking={picking} />
      {chrome.shown && (
        <VariantsRail
          {...{ workspace, view, directions, reviewing }}
          variant={view.focus === TODAY ? undefined : variant.workspace?.design}
          current={at.state}
          picked={Object.keys(picking.picks)}
        />
      )}
      <DesignDock
        away={chrome.away}
        onWake={chrome.wake}
        groups={{
          panel: <PanelButton shown={chrome.shown} onToggle={chrome.togglePanel} />,
          size: <SizeChoices workspace={workspace} current={at.viewport.id} />,
          picks: bar,
          compare: <CompareButton workspace={workspace} on onStop={view.stop} />,
          // A variant's prototype is run from its own view.
          play: view.alone && <Run view={view} />,
        }}
      />
      {chrome.exit}
      {dialog}
      {view.closed && direction && (
        <Banner tone="warn">{`“${direction.name}” is ${direction.state} · read only.`}</Banner>
      )}
    </>
  );
}
