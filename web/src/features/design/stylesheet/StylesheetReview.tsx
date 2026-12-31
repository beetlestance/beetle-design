/* A Stylesheet page in Review: it stands on the stage in place of a screen, with its comments. It is
   approved as a state is, is inspected as a screen is, and has no Play. */
import { useState } from 'react';
import type { Hit } from '../../../../frame/protocol.js';
import { useReviewKeys } from '../../review/useReviewKeys.js';
import { TalkButtons } from '../../sides/TalkButtons.js';
import { ComparePart } from '../CompareButton.js';
import { DesignComments } from '../DesignComments.js';
import { DesignExport } from '../DesignExport.js';
import { DesignComposer } from '../DesignComposer.js';
import { DesignRailOf, useDesignList } from '../DesignRail.js';
import { DesignTop } from '../DesignTop.js';
import { FilledStage } from '../FilledStage.js';
import type { Marks } from '../FrameMarks.js';
import { GoneComments } from '../GoneComments.js';
import type { ScreenDef } from '../model.js';
import { PartApproving } from '../partApproval.js';
import { PartSide } from '../PartSide.js';
import { partModes } from '../usePartInspect.js';
import { isUnfixed, type Placed } from '../places.js';
import { StageBar } from '../StageBar.js';
import { useBoardZoom } from '../useBoardZoom.js';
import { defaultState } from '../usePlay.js';
import { useReviewing, type Reviewing } from '../useReviewing.js';
import { useReviewView, type ReviewView } from '../useReviewView.js';
import { useStageChrome } from '../useStageChrome.js';
import { useQueryChange } from '../view.js';
import type { ReadyWorkspace } from '../workspace.js';
import { PAGE_ID, PLAY_ID } from './board.js';
import { anchorOn, choicesOn, namedOn, pageOfComment, saidOn, subjectOn } from './comments.js';
import { usePageInspect } from './pageInspect.js';
import { changedIn, isDrawn, pageOfComponent, type Page, type PageId } from './pages.js';
import { toPage } from './section.js';
import { StylesheetStage } from './StylesheetStage.js';
import { usePages } from './usePages.js';

/** What the page's comments are told is on view; `page` is undefined where the design lacks it,
    which leaves nothing to press. */
export function pageLooked(
  { design }: ReadyWorkspace,
  screen: ScreenDef,
  view: Pick<ReviewView, 'inspect' | 'look'>,
  { id, page }: { id: string; page: Page | undefined },
) {
  return {
    screen,
    state: defaultState(screen),
    page: {
      key: `style/${id}`,
      holds: ({ comment }: Placed) => pageOfComment(design, comment) === id,
      said: (hit: Hit) =>
        page ? saidOn(design, page, hit) : { element: { file: 'tokens.json', id: 'style', fx: hit.fx, fy: hit.fy } },
    },
    run: false,
    inspect: view.inspect,
    look: view.look,
  };
}

/** The page's comments: they are its own, and the screen says only where one was made from. */
export function usePageReviewing(workspace: ReadyWorkspace, screen: ScreenDef, view: ReviewView, page: Page) {
  return useReviewing(workspace, pageLooked(workspace, screen, view, { id: page.id, page }));
}

/** The pins, each on its item. */
export function marksOn(workspace: ReadyWorkspace, page: Page, { marks, mine }: Reviewing): Marks | undefined {
  if (!marks) return undefined;
  const pins = marks.pins.flatMap((pin) => {
    const placed = mine.find((p) => p.comment.id === pin.comment);
    if (!placed) return [];
    return [{ ...pin, ...anchorOn(page, placed), on: subjectOn(workspace.design, page, placed.comment) }];
  });
  return { ...marks, pins };
}

/** A press places a comment, but for one on a motion's Play; a page of drawings takes none beside
    them. */
export function picked(page: Page, reviewing: Reviewing, hit: Hit | null) {
  if (reviewing.readOnly || (hit && PLAY_ID.test(hit.id))) return;
  const beside = hit?.id === PAGE_ID && isDrawn(page.id);
  reviewing.writing.pick(beside ? null : hit);
}

export function Panel({ workspace, page, reviewing }: { workspace: ReadyWorkspace; page: Page; reviewing: Reviewing }) {
  const { panel, writing } = reviewing;
  return (
    <>
      {panel === 'gone' && <GoneComments workspace={workspace} reviewing={reviewing} />}
      {panel === 'comments' && <DesignComments workspace={workspace} reviewing={reviewing} component="page" />}
      {writing.draft && (
        <DesignComposer
          design={workspace.design}
          reviewing={reviewing}
          elements={choicesOn(page)}
          named={(anchor) => namedOn(page, anchor)}
        />
      )}
      <DesignExport workspace={workspace} reviewing={reviewing} />
    </>
  );
}

/** What Approve covers, and the components whose comments it asks about first. */
export function approvalOf({ design }: ReadyWorkspace, page: Page) {
  const shown = Object.keys(design.components).filter((name) => pageOfComponent(design, name) === page.id);
  return { parts: [{ kind: 'page' as const, name: page.id }], commentsOn: shown };
}

/** The side panel's list, and j and k through it. */
function useList({ workspace, screen }: Props, view: ReviewView) {
  const { index: at, total, previous, next, step: onStep, pick } = view;
  const steps = { at, total, previous, next, onStep };
  const list = useDesignList({ workspace, screen: screen.id, current: '', onPick: pick, steps });
  useReviewKeys({ j: () => list.steps?.onStep(1), k: () => list.steps?.onStep(-1) });
  return list;
}

interface Props {
  workspace: ReadyWorkspace;
  /** The screen the link names, which stays under the page. */
  screen: ScreenDef;
  page: string;
}

/** The pages in the top bar's menu, in place of screens. */
function Top(props: {
  workspace: ReadyWorkspace;
  screen: ScreenDef;
  view: ReviewView;
  page: Page;
  pages: Page[];
  reviewing: Reviewing;
}) {
  const { workspace, screen, view, page, pages, reviewing } = props;
  const [, change] = useQueryChange();
  const { look, state } = view;
  return (
    <DesignTop
      workspace={workspace}
      view="review"
      screens={{
        heading: 'Stylesheet',
        current: page.id,
        list: pages.map(({ id, title }) => ({ id, title })),
        onPick: (id) => change(toPage(id as PageId)),
      }}
      at={{ key: `${screen.id}/${state.id}`, skin: look.skin.id, viewport: look.viewport.id }}
    >
      <TalkButtons
        comments={{
          count: [...reviewing.mine, ...reviewing.earlier].filter((p) => isUnfixed(p.comment)).length,
          expanded: !reviewing.inspecting && reviewing.panel === 'comments',
          onToggle: () => reviewing.toggle('comments'),
        }}
        findings={{ expanded: false, why: 'open a screen to check it', onToggle: () => undefined }}
      />
    </DesignTop>
  );
}

export function StylesheetReview(props: Props) {
  const { workspace, screen } = props;
  const view = useReviewView(workspace, screen, false);
  const { look } = view;
  const { pages, before } = usePages(workspace, look.skin.id);
  const page = pages.find((p) => p.id === props.page) ?? (pages[0] as Page);
  const changed =
    before === undefined
      ? new Set<string>()
      : changedIn(
          page,
          before.find((p) => p.id === page.id),
        );
  const zoom = useBoardZoom(`stylesheet ${page.id}/${look.viewport.width}`);
  useReviewKeys(zoom.keys);
  const chrome = useStageChrome();
  const [percent, setPercent] = useState(100);
  const list = useList(props, view);
  const reviewing = usePageReviewing(workspace, screen, view, page);
  useReviewKeys({ t: () => reviewing.toggle('comments'), c: reviewing.newComment });
  const inspected = usePageInspect(workspace.design, view, page, reviewing);
  return (
    <>
      <Top {...{ workspace, screen, view, page, pages, reviewing }} />
      <main
        id="design-main"
        ref={zoom.rootRef}
        className={`rv-main dz-stage ${chrome.classOf(reviewing.panel !== 'none', zoom.panned)}`}
      >
        <h1 className="sr-only">{`${workspace.answer.project.name}: ${page.title}`}</h1>
        <FilledStage of={`${page.id} ${workspace.design.versionId}`} viewport={look.viewport}>
          {(fit) => (
            <StylesheetStage
              {...{ workspace, screen, page, changed, look, zoom, inspected, fit }}
              marks={marksOn(workspace, page, reviewing)}
              pin={reviewing.pin}
              onPick={(hit) => picked(page, reviewing, hit)}
              onSelect={(id) => {
                const found = reviewing.mine.find((p) => p.comment.id === id);
                if (found) reviewing.select(found);
              }}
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
      <PartApproving workspace={workspace} {...approvalOf(workspace, page)}>
        <PartSide {...{ inspected, reviewing, view }}>
          <Panel {...{ workspace, page, reviewing }} />
        </PartSide>
      </PartApproving>
      <StageBar
        workspace={workspace}
        chrome={chrome}
        size={{ current: look.viewport.id }}
        zoom={{ zoom, scale: percent / 100 }}
        compare={<ComparePart workspace={workspace} />}
        play={partModes(view)}
        playing={undefined}
      />
    </>
  );
}
