/* Review of one screen: its states at the left, the live page with its comment pins and findings, comments and
   decisions, and the dock's skin, viewport, profile and Run. In Run the page is live and the chosen
   state follows what it opens. */
import { useState, type ReactNode } from 'react';
import { Navigate, useParams } from 'react-router-dom';
import type { Anchor } from '../../../frame/protocol.js';
import { useReviewKeys } from '../review/useReviewKeys.js';
import { DesignCompare } from './DesignCompare.js';
import { DesignControls } from './DesignControls.js';
import { DesignPanels } from './DesignPanels.js';
import { DesignTop } from './DesignTop.js';
import { ReviewActions } from './ReviewActions.js';
import { ReviewStage } from './ReviewStage.js';
import { useCheckHere, type CheckedHere } from './useChecks.js';
import { DesignRail } from './DesignRail.js';
import { NotInDesign } from './NotInDesign.js';
import { NoScreen } from './NoScreen.js';
import { useSides } from '../sides/context.js';
import type { ScreenDef } from './model.js';
import type { Shown, Tried } from './trying/link.js';
import { marksOf } from './trying/words.js';
import { carried, screenPath, useQueryChange } from './view.js';
import { useReviewView, type ReviewView } from './useReviewView.js';
import { useStageChrome, type StageChrome } from './useStageChrome.js';
import { PanelTabs } from './PanelTabs.js';

export type { ReviewView };
import type { Choices } from './DesignTop.js';
import type { MoreItem } from './DesignMore.js';
import { unresolvedHere, useReviewing, type Reviewing } from './useReviewing.js';
import { useBoardZoom, type BoardZoom } from './useBoardZoom.js';
import type { ReadyWorkspace } from './workspace.js';

type Drawn = Parameters<typeof ReviewStage>[0]['look'];

/** The findings as outlines, while their panel is open. */
const found = ({ findings }: CheckedHere, { finding }: Reviewing) =>
  findings.map((f) => ({ anchors: f.anchors, severity: f.severity, selected: f.key === finding }));

/** Comments, with what the checks found, or what the value on the page broke. */
function marksFor(
  reviewing: Reviewing,
  checked: CheckedHere,
  { tried, shown }: { tried: Tried | undefined; shown: Shown },
) {
  const { marks, panel } = reviewing;
  if (!marks || panel === 'comments') return marks;
  if (tried) return { ...marks, pins: [], tried: marksOf(shown) };
  return panel === 'checks' ? { ...marks, found: found(checked, reviewing) } : marks;
}

function Stage(props: {
  workspace: ReadyWorkspace;
  view: ReviewView;
  drawn: Drawn;
  reviewing: Reviewing;
  checked: CheckedHere;
  zoom: BoardZoom;
  chrome: StageChrome;
  onScale: (percent: number) => void;
  onElements: (anchors: Anchor[]) => void;
}) {
  const { workspace, view, drawn, reviewing, checked, zoom, chrome, onScale, onElements } = props;
  const { run } = view;
  const marks = marksFor(reviewing, checked, view);
  const select = (id: string) => {
    const found = reviewing.mine.find((p) => p.comment.id === id);
    if (found) reviewing.select(found);
  };
  return (
    // eslint-disable-next-line jsx-a11y-x/click-events-have-key-events, jsx-a11y-x/no-noninteractive-element-interactions -- a press beside the running page closes it, as Escape does
    <main
      id="design-main"
      ref={zoom.rootRef}
      className={`rv-main dz-stage ${chrome.classOf(reviewing.panel !== 'none', zoom.panned)}`}
      onClick={(event) => run && !(event.target as Element).closest('.dz-fig') && view.reset()}
    >
      <h1 className="sr-only">{`${workspace.answer.project.name}: ${drawn.screen.title}`}</h1>
      <ReviewStage
        // A new screen starts a new frame, without the last one's result.
        key={drawn.screen.id}
        workspace={workspace}
        look={drawn}
        viewport={view.look.viewport}
        tried={view.tried}
        zoom={zoom}
        onScale={onScale}
        onOpened={view.opened}
        marks={marks}
        onPick={reviewing.writing.pick}
        onSelect={select}
        onElements={reviewing.writing.draft ? onElements : undefined}
      />
    </main>
  );
}

function useCommentKeys(reviewing: Reviewing) {
  useReviewKeys({
    t: () => reviewing.setPanel(reviewing.panel === 'comments' ? 'none' : 'comments'),
    h: () => reviewing.setPanel(reviewing.panel === 'checks' ? 'none' : 'checks'),
    c: reviewing.newComment,
    a: reviewing.approve,
  });
}

/** What a direction's Review says and does in place of the design's. */
export interface InDirection {
  top: { screens: Choices; more: MoreItem[] | undefined };
  actions: ReactNode;
  /** The states it added or changed. */
  changed: Set<string>;
}

interface ScreenProps {
  workspace: ReadyWorkspace;
  screen: ScreenDef;
  direction?: InDirection | undefined;
}

function Screen({ workspace, screen, direction }: ScreenProps) {
  const view = useReviewView(workspace, screen);
  const [percent, setPercent] = useState(100);
  const [elements, setElements] = useState<Anchor[]>([]);
  const { look, state, run } = view;
  const reviewing = useReviewing(workspace, { screen, state, run, look });
  useCommentKeys(reviewing);
  const zoom = useBoardZoom(`${screen.id}/${look.viewport.id}`);
  useReviewKeys(zoom.keys);
  const chrome = useStageChrome();
  const checked = useCheckHere(
    workspace,
    { screen, state, profile: look.profile.id, skin: look.skin.id },
    look.viewport,
  );
  const drawn = {
    screen,
    state,
    profile: look.profile.id,
    skin: look.skin.id,
    run,
    pin: reviewing.pin,
    fixture: view.tried?.fixture,
  };
  return (
    <>
      <DesignTop
        workspace={workspace}
        view="review"
        screen={screen.id}
        at={{ key: `${screen.id}/${state.id}`, skin: look.skin.id, viewport: look.viewport.id }}
        {...direction?.top}
      >
        <ReviewActions reviewing={reviewing} checked={checked} view={view} actions={direction?.actions} />
      </DesignTop>
      <Stage
        {...{ workspace, view, drawn, reviewing, checked, zoom, chrome }}
        onScale={setPercent}
        onElements={setElements}
      />
      {chrome.rail && (
        <DesignRail
          workspace={workspace}
          screen={screen.id}
          current={state.id}
          changed={direction?.changed}
          tried={view.tried}
          goneOpen={reviewing.panel === 'gone'}
          onGone={() => reviewing.setPanel(reviewing.panel === 'gone' ? 'comments' : 'gone')}
          onPick={view.pick}
          open={chrome.sheet}
          onClose={chrome.closeSheet}
        />
      )}
      <DesignPanels
        {...{ workspace, view, screen, checked, reviewing, elements }}
        tabs={
          <PanelTabs
            tab={reviewing.panel === 'checks' ? 'findings' : 'comments'}
            comments={unresolvedHere(reviewing)}
            findings={checked.result?.reason === null ? checked.findings.length : undefined}
            onTab={(tab) => reviewing.setPanel(tab === 'findings' ? 'checks' : 'comments')}
          />
        }
      />
      <DesignControls {...{ workspace, view, zoom, percent, chrome }} screen={screen.id} />
    </>
  );
}

/** Follows a case to the state it pairs with. */
function ToState({ workspace, place }: { workspace: ReadyWorkspace; place: string }) {
  const [params] = useQueryChange();
  const [screen = '', state = ''] = place.split('/');
  return <Navigate replace to={screenPath(workspace.project, screen) + carried(params, { state })} />;
}

/** The design's own: a case it does not have, or one version against another. */
function OfDesign({ workspace, id }: { workspace: ReadyWorkspace; id: string }) {
  const [params] = useQueryChange();
  const screen = workspace.design.screens.find((s) => s.id === id);
  const against = params.get('against');
  const { pairing } = useSides();
  // A case the design does not have; one that pairs after all shows its state.
  const unit = pairing?.unitOf(params.get('case') ?? '');
  if (unit?.ref) return <ToState workspace={workspace} place={unit.ref} />;
  if (unit) return <NotInDesign workspace={workspace} unit={unit} />;
  if (screen && against) return <DesignCompare workspace={workspace} screen={screen} against={against} />;
  if (screen) return <Screen workspace={workspace} screen={screen} />;
  return <NoScreen workspace={workspace} id={id} />;
}

export function DesignReview(props: { workspace: ReadyWorkspace; direction?: InDirection }) {
  const { workspace, direction } = props;
  const { screen: id = '' } = useParams();
  if (!workspace.direction) return <OfDesign workspace={workspace} id={id} />;
  const screen = workspace.design.screens.find((s) => s.id === id);
  if (!screen) return <NoScreen {...{ workspace, id }} top={direction?.top} />;
  return <Screen {...{ workspace, screen, direction }} />;
}
