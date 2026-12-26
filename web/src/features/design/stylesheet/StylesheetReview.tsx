/* A Stylesheet page in Review: it stands on the stage in place of a screen, drawn live with the
   design's own tokens and motions. There is nothing to edit or comment on here; its Approve stands
   in a right panel of its own. */
import { useEffect, useMemo, useState } from 'react';
import { CompareOff } from '../../../components/DockParts.js';
import { PageCaption, sizeSaid } from '../../../components/PageCaption.js';
import type { Mode, Off } from '../../../components/Modes.js';
import { anchorKey, type Rect } from '../../../../frame/protocol.js';
import { useReviewKeys } from '../../review/useReviewKeys.js';
import { TalkButtons } from '../../sides/TalkButtons.js';
import { useSides } from '../../sides/context.js';
import { DesignRailOf, useDesignList } from '../DesignRail.js';
import { DesignTop } from '../DesignTop.js';
import { LiveFrame, type FrameResult } from '../LiveFrame.js';
import { drawingOf, type Design, type ScreenDef } from '../model.js';
import { liveWords, NotLoading } from '../ReviewStage.js';
import { StageBar } from '../StageBar.js';
import { useBoardZoom, type BoardZoom } from '../useBoardZoom.js';
import { useFit } from '../useFit.js';
import { useReviewView, type ReviewView } from '../useReviewView.js';
import { useStageChrome } from '../useStageChrome.js';
import { useQueryChange } from '../view.js';
import type { ReadyWorkspace } from '../workspace.js';
import { ART, artId, boardOf } from './board.js';
import { changedIn, type Page, type PageId } from './pages.js';
import { toPage } from './section.js';
import { StylePanel, useStylePanel } from './StylePanel.js';
import { usePages } from './usePages.js';

/** The page's own name; no screen of a design can take it. */
const BOARD = 'bd style';

const OFF: Partial<Record<Mode, Off>> = {
  inspect: { name: 'Inspect: open a screen', why: 'Open a screen to inspect it' },
  play: { name: 'Play: open a screen', why: 'Open a screen to play it' },
};

/** How much smaller each artwork is drawn to stay in its cell, from the size it first had. */
function useZooms(page: Page) {
  const [zooms, setZooms] = useState<Record<string, number>>({});
  const anchors = useMemo(
    () => (page.id === 'artwork' ? page.items.map((_, k) => ({ file: `screens/${BOARD}.html`, id: artId(k) })) : []),
    [page],
  );
  const onRects = (rects: Record<string, Rect[]>) => {
    const found = anchors.flatMap((anchor): [string, number][] => {
      const at = rects[anchorKey(anchor)]?.[0];
      if (!at || at.w <= 0 || at.h <= 0 || zooms[anchor.id] !== undefined) return [];
      return [[anchor.id, Math.min(1, ART.width / at.w, ART.height / at.h)]];
    });
    if (found.length > 0) setZooms({ ...zooms, ...Object.fromEntries(found) });
  };
  return { zooms, anchors, onRects };
}

interface StageProps {
  workspace: ReadyWorkspace;
  screen: ScreenDef;
  page: Page;
  changed: ReadonlySet<string>;
  look: ReviewView['look'];
  zoom: BoardZoom;
  onScale: (percent: number) => void;
}

/** The design with the board as one more screen. */
function drawingFor(props: StageProps, html: string) {
  const { workspace, screen, page, look } = props;
  const design: Design = { ...workspace.design, html: { ...workspace.design.html, [BOARD]: html } };
  const state = { id: 'default', open: null };
  return drawingOf(design, {
    screen: { id: BOARD, title: page.title, profiles: screen.profiles, states: [state] },
    state,
    profile: look.profile.id,
    skin: look.skin.id,
  });
}

function Stage(props: StageProps) {
  const { workspace, page, changed, look, zoom, onScale } = props;
  const { viewport } = look;
  const { ref, room, wide } = useFit(viewport.width, viewport.height);
  const scale = zoom.scaleOf({ scale: Math.max(0.05, Math.min(1, room.width / viewport.width)), wide });
  const [result, setResult] = useState<FrameResult>();
  const { zooms, anchors, onRects } = useZooms(page);
  const { both } = useSides();
  const percent = Math.round(scale * 100);
  useEffect(() => onScale(percent), [percent, onScale]);
  const drawing = drawingFor(props, boardOf(page, changed, zooms));
  const failed = !drawing.ok ? drawing.reason : result && !result.ok ? result.reason : undefined;
  const width = viewport.width * scale;
  // The frame fills the stage, and a long page scrolls inside it.
  const height = Math.max(1, room.height);
  return (
    <div className="dz-fit" ref={ref}>
      <figure className="dz-fig" style={{ width }}>
        <PageCaption
          what={[page.title, look.skin.label, sizeSaid(viewport.label, viewport.width)].join(' · ')}
          from={liveWords(workspace, both)}
        />
        <div
          className={failed === undefined || failed === null ? 'dz-fw' : 'dz-fw is-failed'}
          data-w={viewport.width}
          style={{ width, height }}
        >
          {drawing.ok && (
            <LiveFrame
              payload={drawing.payload}
              width={viewport.width}
              height={height / scale}
              scale={scale}
              title={`${page.title} page of the stylesheet, live`}
              onResult={setResult}
              anchors={anchors}
              onRects={onRects}
            />
          )}
          {failed !== undefined && failed !== null && <NotLoading reason={failed} onRetry={undefined} />}
        </div>
      </figure>
    </div>
  );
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
function Top(props: { workspace: ReadyWorkspace; screen: ScreenDef; view: ReviewView; page: Page; pages: Page[] }) {
  const { workspace, screen, view, page, pages } = props;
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
      <TalkButtons why="open a screen or a component to comment" />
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
  const panel = useStylePanel(workspace);
  return (
    <>
      <Top {...{ workspace, screen, view, page, pages }} />
      <main id="design-main" ref={zoom.rootRef} className={`rv-main dz-stage ${chrome.classOf(panel, zoom.panned)}`}>
        <h1 className="sr-only">{`${workspace.answer.project.name}: ${page.title}`}</h1>
        <Stage
          key={`${page.id} ${workspace.design.versionId}`}
          {...{ workspace, screen, page, changed, look, zoom }}
          onScale={setPercent}
        />
      </main>
      {chrome.shown && <DesignRailOf workspace={workspace} list={list} />}
      {panel && <StylePanel workspace={workspace} page={page} />}
      <StageBar
        workspace={workspace}
        chrome={chrome}
        size={{ current: look.viewport.id }}
        zoom={{ zoom, scale: percent / 100 }}
        compare={<CompareOff why="open a screen to compare it" />}
        play={{ mode: 'comment', onMode: () => undefined, off: OFF }}
        playing={undefined}
      />
    </>
  );
}
