/* A component in Review: it stands alone on the stage in place of a screen, with its own comments.
   It is approved as a state is, alone or with its sheet, and has neither Inspect, Play nor Compare. */
import { useMemo, useState } from 'react';
import { CompareOff } from '../../components/DockParts.js';
import type { Off, Mode } from '../../components/Modes.js';
import { Message } from '../../components/Message.js';
import type { Anchor } from '../../../frame/protocol.js';
import { useReviewKeys } from '../review/useReviewKeys.js';
import { TalkButtons } from '../sides/TalkButtons.js';
import { useBreakLook } from './breakUi/useBreakLook.js';
import { toComponent } from './componentSection.js';
import { approvedWith } from './componentSheets.js';
import { ComponentStage } from './ComponentStage.js';
import { hitInFile, inFile, onPage, stageOf, type Staged } from './componentBoard.js';
import { useComponentIndex, type ComponentUses } from './componentUses.js';
import { DesignComments } from './DesignComments.js';
import { DesignComposer } from './DesignComposer.js';
import { DesignRailOf, useDesignList } from './DesignRail.js';
import { DesignTop } from './DesignTop.js';
import type { Marks } from './FrameMarks.js';
import { PartApproving } from './partApproval.js';
import { GoneComments } from './GoneComments.js';
import { titleOf, type ScreenDef } from './model.js';
import { isUnfixed } from './places.js';
import { StageBar } from './StageBar.js';
import { useBoardZoom } from './useBoardZoom.js';
import { useReviewing, type Reviewing } from './useReviewing.js';
import { useReviewView, type ReviewView } from './useReviewView.js';
import { defaultState } from './usePlay.js';
import { useStageChrome } from './useStageChrome.js';
import { useQueryChange } from './view.js';
import type { ReadyWorkspace } from './workspace.js';

const OFF: Partial<Record<Mode, Off>> = {
  inspect: { name: 'Inspect: open a screen', why: 'Open a screen to inspect it' },
  play: { name: 'Play: open a screen', why: 'Open a screen to play it' },
};

interface Props {
  workspace: ReadyWorkspace;
  /** The screen the link names, which stays under the component. */
  screen: ScreenDef;
  name: string;
}

/** The pins of the component's comments, on the kind each was made on. */
function marksOn(staged: Staged, reviewing: Reviewing, drafted: number): Marks {
  const { pins = [], draft } = reviewing.marks ?? {};
  const kindOf = (id: string) => {
    const variant = reviewing.mine.find((p) => p.comment.id === id)?.comment.variant ?? '';
    return Math.max(
      0,
      staged.kinds.findIndex((k) => k.variant === variant),
    );
  };
  return {
    pins: pins.map((pin) => ({ ...pin, ...onPage(kindOf(pin.comment), pin.id) })),
    draft: draft && { ...draft, ...onPage(drafted, draft.id) },
    boxes: [],
  };
}

/** What the comments are told is on view: the component, and the use the kind is drawn from. */
function lookedAt({ workspace, screen, name }: Props, view: ReviewView, staged: Staged, kind: number) {
  const drawn = staged.kinds[kind] ?? staged.kinds[0];
  const from = workspace.design.screens.find((s) => s.id === drawn?.sample.screen) ?? screen;
  return {
    screen: from,
    state: defaultState(from),
    component: { name, variant: drawn?.variant ?? '' },
    run: false,
    look: view.look,
  };
}

/** The elements a comment can name, each once, as the component's file has them. */
function namedOnce(staged: Staged, name: string, anchors: Anchor[]): Anchor[] {
  const found = anchors.flatMap((a) => inFile(staged.design, name, a)?.anchor ?? []);
  return [...new Map(found.map((a) => [a.id, a])).values()];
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

function Panel(props: { workspace: ReadyWorkspace; reviewing: Reviewing; elements: Anchor[] }) {
  const { workspace, reviewing, elements } = props;
  return (
    <>
      {reviewing.panel === 'gone' && <GoneComments workspace={workspace} reviewing={reviewing} />}
      {reviewing.panel !== 'gone' && reviewing.panel !== 'none' && (
        <DesignComments workspace={workspace} reviewing={reviewing} component />
      )}
      {reviewing.writing.draft && (
        <DesignComposer design={workspace.design} reviewing={reviewing} elements={elements} />
      )}
    </>
  );
}

/** The top bar's menu, of components in place of screens. */
const choicesOf = ({ design }: ReadyWorkspace, current: string, onPick: (id: string) => void) => ({
  heading: 'Components',
  current,
  list: Object.keys(design.components).map((id) => ({ id, title: titleOf(id) })),
  onPick,
});

function Shown(props: Props & { uses: ComponentUses }) {
  const { workspace, screen, name, uses } = props;
  const [, change] = useQueryChange();
  const view = useReviewView(workspace, screen, false);
  const { look, state } = view;
  const breaks = useBreakLook(workspace, screen, { ...look, state, marked: false });
  const base = breaks.fixture ?? workspace.design.fixtures[look.profile.id] ?? {};
  const staged = useMemo(() => stageOf(workspace.design, name, uses, base), [workspace.design, name, uses, base]);
  const [pressed, setPressed] = useState({ name, kind: 0 });
  // Another component starts at its first kind.
  const kind = pressed.name === name ? pressed.kind : 0;
  const [elements, setElements] = useState<Anchor[]>([]);
  const reviewing = useReviewing(workspace, lookedAt(props, view, staged, kind));
  const approval = useMemo(() => approvedWith(workspace.design, name), [workspace.design, name]);
  useReviewKeys({ t: () => reviewing.toggle('comments'), c: reviewing.newComment });
  const zoom = useBoardZoom(`component ${name}/${breaks.viewport.width}`);
  useReviewKeys(zoom.keys);
  const chrome = useStageChrome();
  const [percent, setPercent] = useState(100);
  const list = useList(props, view);
  const open = reviewing.mine.filter((p) => isUnfixed(p.comment)).length;
  const talking = reviewing.panel !== 'none';
  return (
    <>
      <DesignTop
        workspace={workspace}
        view="review"
        screens={choicesOf(workspace, name, (id) => change(toComponent(id)))}
        at={{ key: `${screen.id}/${state.id}`, skin: look.skin.id, viewport: look.viewport.id }}
      >
        <TalkButtons
          comments={{ count: open, expanded: talking, onToggle: () => reviewing.toggle('comments') }}
          findings={{ expanded: false, why: 'open a screen to check it', onToggle: () => undefined }}
        />
      </DesignTop>
      <main id="design-main" ref={zoom.rootRef} className={`rv-main dz-stage ${chrome.classOf(talking, zoom.panned)}`}>
        <h1 className="sr-only">{`${workspace.answer.project.name}: ${titleOf(name)} component`}</h1>
        <ComponentStage
          key={name}
          {...{ workspace, staged, name, look, zoom }}
          viewport={breaks.viewport}
          conditions={breaks.conditions}
          marks={marksOn(staged, reviewing, kind)}
          onPick={(hit) => {
            const found = hit && hitInFile(staged.design, name, hit);
            if (found) setPressed({ name, kind: found.kind });
            if (!reviewing.readOnly) reviewing.writing.pick(found ? found.hit : null);
          }}
          onSelect={(id) => {
            const found = reviewing.mine.find((p) => p.comment.id === id);
            if (found) reviewing.select(found);
          }}
          onElements={reviewing.writing.draft ? (all) => setElements(namedOnce(staged, name, all)) : undefined}
          onScale={setPercent}
        />
      </main>
      {chrome.shown && (
        <DesignRailOf
          workspace={workspace}
          list={list}
          goneOpen={reviewing.panel === 'gone'}
          onGone={() => reviewing.setPanel(reviewing.panel === 'gone' ? 'comments' : 'gone')}
        />
      )}
      <PartApproving workspace={workspace} parts={approval.parts} name={approval.sheet} none={approval.none}>
        <Panel {...{ workspace, reviewing, elements }} />
      </PartApproving>
      <StageBar
        workspace={workspace}
        chrome={chrome}
        size={{ current: breaks.viewport.id }}
        zoom={{ zoom, scale: percent / 100 }}
        compare={<CompareOff why="open a screen to compare it" />}
        play={{ mode: 'comment', onMode: () => undefined, off: OFF }}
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
  const uses = useComponentIndex(workspace.design, profile?.id ?? '')?.get(name);
  if (uses) return <Shown {...props} uses={uses} />;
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
