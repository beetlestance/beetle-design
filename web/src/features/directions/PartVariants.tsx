/* Review with Compare on variants where the link puts a component or a Stylesheet page on the stage:
   today's design and the variants of it, and the comments of the one in focus at the right. A part
   is shared by screens, so it has no pick: an Admin uses the whole variant. */
import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { anchorKey, type Anchor } from '../../../frame/protocol.js';
import { useProjectRole, useReadOnly } from '../../app/account.js';
import { Banner } from '../../components/Banner.js';
import { ApprovingContext, type Approving } from '../../components/ApproveFoot.js';
import { useTheme } from '../../components/Theme.js';
import { lookedAt } from '../design/ComponentReview.js';
import type { ComponentPage } from '../design/componentSheets.js';
import type { Staged } from '../design/componentBoard.js';
import { CompareButton } from '../design/CompareButton.js';
import { DesignComments } from '../design/DesignComments.js';
import { DesignComposer } from '../design/DesignComposer.js';
import { DesignExport } from '../design/DesignExport.js';
import { DesignTop, type Choices } from '../design/DesignTop.js';
import { GoneComments } from '../design/GoneComments.js';
import { screenUnder, stateName } from '../design/model.js';
import { isUnfixed } from '../design/places.js';
import { StageBar } from '../design/StageBar.js';
import { choicesOn, namedOn } from '../design/stylesheet/comments.js';
import { pagesOf } from '../design/stylesheet/pages.js';
import { pageLooked } from '../design/stylesheet/StylesheetReview.js';
import { useBoardZoom } from '../design/useBoardZoom.js';
import { PART_OFF } from '../design/usePartInspect.js';
import { defaultState } from '../design/usePlay.js';
import { useReviewing, type Reviewing } from '../design/useReviewing.js';
import type { ReviewView } from '../design/useReviewView.js';
import { useStageChrome } from '../design/useStageChrome.js';
import { carried, lookOf, screenPath, toMode, useQueryChange } from '../design/view.js';
import type { ReadyWorkspace } from '../design/workspace.js';
import { TalkButtons } from '../sides/TalkButtons.js';
import { useReviewKeys } from '../review/useReviewKeys.js';
import { firstDiffering, designsOf } from './compared.js';
import type { Direction } from './data.js';
import { columnWorkspace, directionAnswer, nextName } from './model.js';
import { toPart, type VariantPart } from './parts.js';
import { isLong, PartBoard } from './PartBoard.js';
import { PartOverlay } from './PartOverlay.js';
import { useStaged, type PartFocus } from './PartStage.js';
import { UseDialog } from './UseDialog.js';
import { firstPart, type Parts } from './useParts.js';
import { useVariant } from './useVariant.js';
import { TODAY } from './useVariantsView.js';
import { useTray } from './VariantsBar.js';
import { VARIANT_BOARDS, pointAtApprove, useMaking } from './VariantsReview.js';
import { VariantsRail } from './VariantsRail.js';
import type { VariantsView } from './useVariantsView.js';
import type { People } from '../../app/people.js';

interface Props {
  workspace: ReadyWorkspace;
  view: VariantsView;
  directions: Direction[];
  people: People | undefined;
  parts: Parts;
  /** The screen the link names, which stays under the part. */
  screen: string;
  part: VariantPart;
}

const nothing = () => undefined;
const OFF: Approving = { why: 'Variants are not approved. Use one first.', onApprove: nothing, onUndo: nothing };

/** The variant in focus, or today's design while it is read, with its comments. */
function useFocused(props: Props, look: ReviewView['look']) {
  const { workspace, view, people, part } = props;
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
  const { design } = reviewed;
  const component = part.ref.kind === 'component';
  const drawn = useStaged(component ? design : undefined, workspace.design, part, look.profile.id);
  const staged = typeof drawn.staged === 'object' ? drawn.staged : undefined;
  const [pressed, setPressed] = useState<{ key: string; kind: number }>();
  const first = staged?.kinds.findIndex((k) => k.component === part.ref.name) ?? 0;
  const kind = pressed?.key === part.key ? pressed.kind : Math.max(0, first);
  const under = screenUnder(design, props.screen);
  const found = component ? undefined : pagesOf(design, look.skin.id).find((p) => p.id === part.ref.name);
  const reviewing = useReviewing(
    reviewed,
    component
      ? componentLooked(reviewed, { under, look, part, page: drawn.page, staged, kind })
      : pageLooked(reviewed, under, { look, inspect: false }, { id: part.ref.name, page: found }),
  );
  const press = (to: number) => setPressed({ key: part.key, kind: to });
  return { reviewed, reviewing, kind, press, page: found };
}

interface Staging {
  under: ReturnType<typeof screenUnder>;
  look: ReviewView['look'];
  part: VariantPart;
  page: ComponentPage;
  staged: Staged | undefined;
  kind: number;
}

const componentLooked = (workspace: ReadyWorkspace, at: Staging) =>
  lookedAt(
    { workspace, screen: at.under, name: at.part.ref.name, page: at.page },
    { look: at.look, inspect: false },
    at.staged ?? { kinds: [] },
    at.kind,
  );

type InFocus = ReturnType<typeof useFocused>;

/** A component's panel is its uses until asked otherwise; here it is the comments. */
const talking = ({ panel }: Reviewing) => panel === 'comments' || panel === 'uses';

function useKeys(view: VariantsView, reviewing: Reviewing) {
  useReviewKeys({
    t: () => reviewing.setPanel(talking(reviewing) ? 'none' : 'comments'),
    c: view.overlay ? undefined : reviewing.newComment,
    a: () => pointAtApprove(reviewing),
    Escape: () => (view.alone || view.overlay ? view.all() : view.stop()),
  });
}

/** The first part that one of the directions changes, else the first screen and state. */
function useElsewhere({ workspace, view, parts, part }: Props) {
  const [, change] = useQueryChange();
  return (directions: readonly Direction[]) => {
    const found = firstPart(parts, directions);
    if (found && found.key !== part.key) return { title: found.title, go: () => change(toPart(found.ref)) };
    const designs = designsOf(workspace.design, view.compared, directions);
    const from = view.screens[0]?.id ?? '';
    const first = firstDiffering(view.compared, directions, { screens: view.screens, designs, from });
    const title = view.screens.find((s) => s.id === first?.screen)?.title;
    return first && { title: `${title} · ${stateName(first.state)}`, go: () => view.go(first.screen, first.state) };
  };
}

/** The pages in the top bar's menu, in place of screens. */
function useChoices({ parts, part, screen, workspace }: Props): Choices {
  const [, change] = useQueryChange();
  const component = part.ref.kind === 'component';
  const list = component ? parts.lists.components : parts.lists.pages;
  return {
    heading: component ? 'Components' : 'Stylesheet',
    current: part.key,
    under: screenUnder(workspace.design, screen).id,
    label: part.title,
    list: list.map(({ key, title }) => ({ id: key, title })),
    onPick: (key) => {
      const found = list.find((p) => p.key === key);
      if (found) change(toPart(found.ref));
    },
  };
}

function Top(props: Props & { focused: InFocus; look: ReviewView['look'] }) {
  const { workspace, look, focused } = props;
  const { reviewing } = focused;
  const choices = useChoices(props);
  const under = choices.under ?? '';
  const state = defaultState(screenUnder(workspace.design, under)).id;
  return (
    <DesignTop
      workspace={workspace}
      view="review"
      screens={choices}
      at={{ key: `${under}/${state}`, skin: look.skin.id, viewport: look.viewport.id }}
    >
      <TalkButtons
        comments={{
          count: [...reviewing.mine, ...reviewing.earlier].filter((p) => isUnfixed(p.comment)).length,
          expanded: talking(reviewing),
          onToggle: () => reviewing.setPanel(talking(reviewing) ? 'none' : 'comments'),
        }}
        findings={{ expanded: false, why: 'open a screen to check it', onToggle: nothing }}
      />
    </DesignTop>
  );
}

/** The elements a comment names, each once. */
const once = (anchors: Anchor[]) => [...new Map(anchors.map((a) => [anchorKey(a), a])).values()];

/** What the comments panel is told is on the stage. */
function calledOf({ ref, sheet }: VariantPart) {
  if (ref.kind === 'page') return 'page';
  return sheet ? 'sheet' : true;
}

interface PanelsProps {
  props: Props;
  focused: InFocus;
  elements: Anchor[];
}

function Panels({ props, focused, elements }: PanelsProps) {
  const { view, part } = props;
  const { reviewed, reviewing, page } = focused;
  const viewer = useReadOnly();
  const name = view.direction?.name ?? 'Today’s design';
  return (
    <ApprovingContext.Provider value={viewer ? undefined : OFF}>
      {talking(reviewing) && (
        <DesignComments
          workspace={reviewed}
          reviewing={reviewing}
          component={calledOf(part)}
          variant={{ name, screen: part.title, alone: view.alone }}
        />
      )}
      {reviewing.panel === 'gone' && <GoneComments workspace={reviewed} reviewing={reviewing} />}
      {reviewing.writing.draft && (
        <DesignComposer
          design={reviewed.design}
          reviewing={reviewing}
          elements={page ? choicesOn(page) : once(elements)}
          {...(page && { named: (anchor: Anchor) => namedOn(page, anchor) })}
        />
      )}
      <DesignExport workspace={reviewed} reviewing={reviewing} />
    </ApprovingContext.Provider>
  );
}

/** Asks before a variant is used, then opens the version it made on the same part. */
function useUsing(props: Props) {
  const { workspace, view, parts, part, screen } = props;
  const { project, answer } = workspace;
  const [params] = useQueryChange();
  const navigate = useNavigate();
  const admin = useProjectRole() === 'admin';
  const [asked, setAsked] = useState<{ direction: Direction; from: Element }>();
  const onUse = (direction: Direction, from: Element) => setAsked({ direction, from });
  const titles = (list: VariantPart[], direction: Direction) =>
    list.filter((p) => parts.looks(direction, p) === 'differs').map((p) => p.title);
  const made = () => {
    const kept = carried(params, { ...toPart(part.ref), version: undefined });
    void navigate(screenPath(project, screenUnder(workspace.design, screen).id) + kept);
  };
  const dialog = admin && asked && (
    <UseDialog
      {...{ project }}
      direction={asked.direction}
      from={asked.from}
      changes={{
        screens: view.screens.filter((s) => asked.direction.differs.includes(s.id)).map((s) => s.title),
        components: titles(parts.lists.components, asked.direction),
        pages: titles(parts.lists.pages, asked.direction),
      }}
      open={view.open.length}
      next={nextName(answer.versions)}
      onMade={made}
      onClose={() => setAsked(undefined)}
    />
  );
  return { onUse, dialog };
}

/** Why one is not laid over the other here; empty where it can be. */
function noOverlayOf({ view, part, parts }: Props) {
  if (part.ref.kind === 'page') return 'a Stylesheet page is compared side by side';
  if (part.sheet) return 'a page of components is compared side by side';
  return view.against && parts.looks(view.against, part) !== 'same' ? '' : 'no variant changes this component';
}

const off = (mode: string, why: string) => ({ name: `${mode}: ${why}`, why });

/** What a press on a page does here, and why the other modes are off. */
function modesOf(view: VariantsView) {
  const only = 'Swipe and Difference only compare';
  if (view.overlay) return { comment: off('Comment', only), inspect: off('Inspect', only), play: off('Play', only) };
  return { ...PART_OFF, inspect: off('Inspect', 'Inspect works on today’s design') };
}

/** A comment half written belongs to the one that was in focus, which stays drawn while it is. */
function useMoving(view: VariantsView, reviewing: Reviewing): VariantsView {
  const leaving = (id: string) => {
    if (id !== view.focus) reviewing.close();
  };
  const writing = reviewing.writing.draft !== undefined;
  const { focus, hold } = view;
  useEffect(() => {
    if (writing && focus !== TODAY) hold(focus);
  }, [writing, focus, hold]);
  return {
    ...view,
    onFocus: (id) => {
      leaving(id);
      view.onFocus(id);
    },
    show: (id) => {
      leaving(id);
      view.show(id);
    },
  };
}

export function PartVariants(props: Props) {
  const { workspace, view, directions, people, parts, part } = props;
  const [params] = useQueryChange();
  const theme = useTheme();
  const look = lookOf(workspace.design, params, theme);
  const focused = useFocused(props, look);
  const { reviewing, kind, press } = focused;
  const [elements, setElements] = useState<Anchor[]>([]);
  const focus: PartFocus = { reviewing, kind, press, onElements: setElements };
  const chrome = useStageChrome();
  const zoom = useBoardZoom(`${part.key}/${look.viewport.id}`, VARIANT_BOARDS);
  useReviewKeys(zoom.keys);
  useKeys(view, reviewing);
  const { picking, bar, dialog: picksDialog } = useMaking(props);
  const using = useUsing(props);
  const elsewhere = useElsewhere(props);
  const ways = useTray(view, noOverlayOf(props));
  const moving = useMoving(view, reviewing);
  return (
    <>
      <Top {...props} {...{ focused, look }} />
      <main
        id="design-main"
        ref={zoom.rootRef}
        className={`rv-main dz-stage vr-main ${chrome.classOf(reviewing.panel !== 'none', false)}`}
      >
        <h1 className="sr-only">{`${workspace.answer.project.name}: variants of ${part.title}`}</h1>
        {view.overlay && view.against && !isLong(part) ? (
          <PartOverlay {...{ workspace, part, look, people, zoom }} way={view.overlay} direction={view.against} />
        ) : (
          <PartBoard
            {...{ part, parts, look, zoom, people, focus, elsewhere }}
            today={workspace}
            view={moving}
            closed={directions.filter((d) => d.state !== 'open')}
            onUse={using.onUse}
          />
        )}
      </main>
      <Panels {...{ props, focused, elements }} />
      {chrome.shown && (
        <VariantsRail
          {...{ workspace, view, directions, reviewing, parts }}
          variant={undefined}
          played={undefined}
          current={undefined}
          playing={undefined}
          picked={Object.keys(picking.picks)}
        />
      )}
      <StageBar
        workspace={workspace}
        chrome={chrome}
        size={{ current: look.viewport.id }}
        zoom={{ zoom, scale: zoom.shown }}
        compare={<CompareButton workspace={workspace} on onStop={view.stop} ways={ways} />}
        play={{ mode: 'comment', onMode: (mode) => view.change(toMode(mode)), off: modesOf(view) }}
        playing={undefined}
        picks={bar}
      />
      {picksDialog}
      {using.dialog}
      {view.closed && view.direction && (
        <Banner tone="info">{`“${view.direction.name}” is ${view.direction.state} · read only.`}</Banner>
      )}
    </>
  );
}
