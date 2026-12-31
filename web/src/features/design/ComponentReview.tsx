/* A component in Review: it stands alone on the stage in place of a screen, or with the others of its
   sheet, with their comments. It is approved as a state is, a sheet in one go, is inspected as a
   screen is, and has no Play. */
import { useMemo, useState } from 'react';
import { Message } from '../../components/Message.js';
import { anchorKey, type Anchor, type Hit } from '../../../frame/protocol.js';
import { useReviewKeys } from '../review/useReviewKeys.js';
import { TalkButtons } from '../sides/TalkButtons.js';
import { ComparePart } from './CompareButton.js';
import { useBreakLook } from './breakUi/useBreakLook.js';
import { toComponent } from './componentSection.js';
import { ComponentPanel } from './ComponentPanel.js';
import { ComponentStage } from './ComponentStage.js';
import { useComponentInspect } from './componentInspect.js';
import { PartSide } from './PartSide.js';
import { partModes } from './usePartInspect.js';
import { hitInFile, inFile, onPage, stageOf, type Staged } from './componentBoard.js';
import { componentPages, pageOf, type ComponentPage } from './componentSheets.js';
import { type ComponentIndex } from './componentUses.js';
import { useComponentIndex } from './useComponentIndex.js';
import { DesignRailOf, useDesignList } from './DesignRail.js';
import { DesignTop } from './DesignTop.js';
import { FilledStage } from './FilledStage.js';
import type { Marks } from './FrameMarks.js';
import { contentOfAll } from './folders.js';
import type { ScreenDef } from './model.js';
import { PartApproving } from './partApproval.js';
import { partsOfPage } from './partStands.js';
import { isUnfixed } from './places.js';
import { StageBar } from './StageBar.js';
import { useBoardZoom } from './useBoardZoom.js';
import { useReviewing, type Reviewing } from './useReviewing.js';
import { useReviewView, type ReviewView } from './useReviewView.js';
import { defaultState } from './usePlay.js';
import { useStageChrome } from './useStageChrome.js';
import { useQueryChange } from './view.js';
import type { ReadyWorkspace } from './workspace.js';

interface Props {
  workspace: ReadyWorkspace;
  /** The screen the link names, which stays under the component. */
  screen: ScreenDef;
  name: string;
}

/** The pins of the page's comments, each on the kind of its component it was made on. */
export function marksOn({ kinds }: Staged, reviewing: Reviewing, drafted: number): Marks {
  const { pins = [], draft } = reviewing.marks ?? {};
  const firstOf = (component: string | undefined) => kinds.findIndex((k) => k.component === component);
  const kindOf = (id: string) => {
    const { component, variant = '' } = reviewing.mine.find((p) => p.comment.id === id)?.comment ?? {};
    const same = kinds.findIndex((k) => k.component === component && k.variant === variant);
    return same < 0 ? firstOf(component) : same;
  };
  const draftedOn = (file: string) =>
    file === `components/${kinds[drafted]?.component}.html`
      ? drafted
      : firstOf(/^components\/(.+)\.html$/.exec(file)?.[1]);
  return {
    pins: pins.flatMap((pin) => {
      const k = kindOf(pin.comment);
      return k < 0 ? [] : [{ ...pin, ...onPage(k, pin.id) }];
    }),
    draft: draft && { ...draft, ...onPage(draftedOn(draft.file), draft.id) },
    boxes: [],
  };
}

/** What the comments are told is on view: the component last pressed, the use its kind is drawn from,
    and the sheet. */
export function lookedAt(
  props: Props & { page: ComponentPage },
  view: Pick<ReviewView, 'inspect' | 'look'>,
  staged: Pick<Staged, 'kinds'>,
  kind: number,
) {
  const { workspace, screen, name, page } = props;
  const drawn = staged.kinds[kind];
  const from = workspace.design.screens.find((s) => s.id === drawn?.sample.screen) ?? screen;
  return {
    screen: from,
    state: defaultState(from),
    component: {
      name: drawn?.component ?? name,
      variant: drawn?.variant ?? '',
      sheet: page.sheet ? page : undefined,
    },
    run: false,
    inspect: view.inspect,
    look: view.look,
  };
}

/** The elements a comment can name, each once, as the components' files have them: those of the
    component last pressed first. */
function namedOnce(staged: Staged, name: string, anchors: Anchor[]): Anchor[] {
  const found = anchors.flatMap((a) => inFile(staged, a)?.anchor ?? []);
  const own = `components/${name}.html`;
  return [...new Map(found.map((a) => [anchorKey(a), a])).values()].sort(
    (a, b) => Number(b.file === own) - Number(a.file === own),
  );
}

/** The page's components drawn, and which kind is meant: the one last pressed, else the first of the
    component the link names. */
function useStaged(props: Props & { page: ComponentPage; index: ComponentIndex }, base: Record<string, unknown>) {
  const { workspace, name, page, index } = props;
  const staged = useMemo(() => {
    const members = page.names.flatMap((member) => {
      const uses = index.get(member);
      return uses ? [{ name: member, uses }] : [];
    });
    return stageOf(workspace.design, members, base, { sheet: page.sheet ? page.title : undefined });
  }, [workspace.design, page, index, base]);
  const [pressed, setPressed] = useState<{ name: string; kind: number }>();
  const first = staged.kinds.findIndex((k) => k.component === name);
  const kind = pressed?.name === name ? pressed.kind : first;
  return { staged, kind, press: (to: number) => setPressed({ name, kind: to }) };
}

/** The side panel's list, and j and k through it. */
function useList(props: Props, view: ReviewView) {
  const { index: at, total, previous, next, step: onStep, pick } = view;
  const steps = { at, total, previous, next, onStep };
  const list = useDesignList({
    workspace: props.workspace,
    screen: props.screen.id,
    current: '',
    onPick: pick,
    steps,
  });
  useReviewKeys({ j: () => list.steps?.onStep(1), k: () => list.steps?.onStep(-1) });
  return list;
}

/** The top bar's menu, of components and sheets in place of screens. */
export function choicesOf(
  { design }: ReadyWorkspace,
  page: ComponentPage,
  under: string,
  onPick: (name: string) => void,
) {
  const pages = componentPages(design);
  return {
    heading: 'Components',
    current: page.key,
    under,
    label: page.sheet ? page.title : page.key,
    list: pages.map(({ key, title }) => ({ id: key, title })),
    onPick: (id: string) => onPick(pages.find((p) => p.key === id)?.names[0] ?? id),
  };
}

/** What Approve covers: the component or its whole sheet. A piece, which no list has, is not
    approved. */
export function approvalOf({ design }: ReadyWorkspace, page: ComponentPage) {
  const parts = componentPages(design).includes(page) ? partsOfPage(page) : [];
  return { parts, name: page.sheet ? page.title : undefined };
}

/** What a press on the stage does: it says which component is meant, and places a comment. */
export function presses(at: {
  staged: Staged;
  reviewing: Reviewing;
  press: (kind: number) => void;
  kind: number;
  name: string;
  setElements: (elements: Anchor[]) => void;
}) {
  const { staged, reviewing, press, kind, name, setElements } = at;
  const meant = staged.kinds[kind]?.component ?? name;
  return {
    onPick: (hit: Hit | null) => {
      const found = hit && hitInFile(staged, hit);
      if (found) press(found.kind);
      if (!reviewing.readOnly) reviewing.writing.pick(found ? found.hit : null);
    },
    onSelect: (id: string) => {
      const found = reviewing.mine.find((p) => p.comment.id === id);
      if (found) reviewing.select(found);
    },
    onElements: reviewing.writing.draft ? (all: Anchor[]) => setElements(namedOnce(staged, meant, all)) : undefined,
  };
}

/** The pages of components in the top bar's menu, and the comments button. */
function Top(
  props: Pick<Props, 'workspace' | 'screen'> & { page: ComponentPage; view: ReviewView; reviewing: Reviewing },
) {
  const { workspace, screen, page, view, reviewing } = props;
  const [, change] = useQueryChange();
  const { look, state } = view;
  return (
    <DesignTop
      workspace={workspace}
      view="review"
      screens={choicesOf(workspace, page, screen.id, (to) => change(toComponent(to)))}
      at={{ key: `${screen.id}/${state.id}`, skin: look.skin.id, viewport: look.viewport.id }}
    >
      <TalkButtons
        comments={{
          count: reviewing.mine.filter((p) => isUnfixed(p.comment)).length,
          expanded: !reviewing.inspecting && reviewing.panel === 'comments',
          onToggle: () => reviewing.toggle('comments'),
        }}
        findings={{ expanded: false, why: 'open a screen to check it', onToggle: () => undefined }}
      />
    </DesignTop>
  );
}

function Shown(props: Props & { page: ComponentPage; index: ComponentIndex }) {
  const { workspace, screen, name, page, index } = props;
  const view = useReviewView(workspace, screen, false);
  const { look, state } = view;
  const breaks = useBreakLook(workspace, screen, { ...look, state, marked: false });
  const base = breaks.fixture ?? contentOfAll(workspace.design, look.profile.id) ?? {};
  const { staged, kind, press } = useStaged(props, base);
  const [elements, setElements] = useState<Anchor[]>([]);
  const reviewing = useReviewing(workspace, lookedAt(props, view, staged, kind));
  const approval = approvalOf(workspace, page);
  useReviewKeys({ t: () => reviewing.toggle('comments'), c: reviewing.newComment });
  const zoom = useBoardZoom(`component ${page.key}/${breaks.viewport.width}`);
  useReviewKeys(zoom.keys);
  const chrome = useStageChrome();
  const [percent, setPercent] = useState(100);
  const list = useList(props, view);
  const inspected = useComponentInspect({
    design: workspace.design,
    view,
    staged,
    page,
    reviewing,
    press,
  });
  const talking = reviewing.panel !== 'none';
  const said = `${page.title} ${page.sheet ? 'components' : 'component'}`;
  // A sheet is as long as it is, and scrolls.
  const scrolls = zoom.panned || page.sheet;
  return (
    <>
      <Top {...{ workspace, screen, page, view, reviewing }} />
      <main
        id="design-main"
        ref={zoom.rootRef}
        className={`rv-main dz-stage ${chrome.classOf(talking, scrolls)}`}
        data-top={(page.sheet && !zoom.panned) || undefined}
      >
        <h1 className="sr-only">{`${workspace.answer.project.name}: ${said}`}</h1>
        <FilledStage
          of={page.key}
          anew={`${workspace.design.versionId} ${breaks.viewport.width}`}
          viewport={breaks.viewport}
        >
          {(fit) => (
            <ComponentStage
              {...{ workspace, staged, name, look, zoom, inspected, fit }}
              viewport={breaks.viewport}
              conditions={breaks.conditions}
              marks={marksOn(staged, reviewing, kind)}
              {...presses({ staged, reviewing, press, kind, name, setElements })}
              onScale={setPercent}
            />
          )}
        </FilledStage>
      </main>
      {chrome.shown && (
        <DesignRailOf
          workspace={workspace}
          list={list}
          goneOpen={reviewing.panel === 'gone'}
          onGone={() => reviewing.setPanel(reviewing.panel === 'gone' ? 'comments' : 'gone')}
        />
      )}
      <PartApproving workspace={workspace} {...approval}>
        <PartSide {...{ inspected, reviewing, view }}>
          <ComponentPanel {...{ workspace, page, name, index, reviewing, elements }} />
        </PartSide>
      </PartApproving>
      <StageBar
        workspace={workspace}
        chrome={chrome}
        size={{ current: breaks.viewport.id }}
        zoom={{ zoom, scale: percent / 100 }}
        compare={<ComparePart workspace={workspace} />}
        play={partModes(view)}
        playing={undefined}
      />
    </>
  );
}

export function ComponentReview(props: Props) {
  const { workspace, name } = props;
  const [params] = useQueryChange();
  const profiles = workspace.design.file.profiles;
  const profile = profiles.find((p) => p.id === params.get('profile')) ?? profiles[0];
  const index = useComponentIndex(workspace.design, profile?.id ?? '');
  if (index?.has(name)) return <Shown {...props} page={pageOf(workspace.design, name)} index={index} />;
  return (
    <>
      <DesignTop workspace={workspace} view="review" />
      <main id="design-main" className="rv-main dz-page">
        <Message role="status" going="Opening">
          <p>Opening the component</p>
        </Message>
      </main>
    </>
  );
}
