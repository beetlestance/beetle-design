/* The frame around a component or page compared with an earlier version: the top bar, the panel's
   list, the part's own panel and the dock, as Compare has them. */
import type { ReactNode } from 'react';
import { nextMode, type LiveWay } from '../review/compare/modes.js';
import { useReviewKeys } from '../review/useReviewKeys.js';
import { TalkButtons } from '../sides/TalkButtons.js';
import { stopComparing } from './AgainstPick.js';
import { CompareButton } from './CompareButton.js';
import { laidOver, modesOff } from './compareModes.js';
import { DesignRailOf, useDesignList } from './DesignRail.js';
import { DesignTop, type Choices } from './DesignTop.js';
import type { ScreenDef } from './model.js';
import { isUnfixed } from './places.js';
import { StageBar, WayTray } from './StageBar.js';
import { useBoardZoom, type BoardZoom } from './useBoardZoom.js';
import type { Reviewing } from './useReviewing.js';
import type { ReviewView } from './useReviewView.js';
import { useStageChrome } from './useStageChrome.js';
import { useQueryChange } from './view.js';
import type { ReadyWorkspace } from './workspace.js';
import { moving } from '../../components/boardMoves.js';

export interface PartProps {
  workspace: ReadyWorkspace;
  /** The screen the link names, which stays under the part. */
  screen: ScreenDef;
  against: string;
  name: string;
}

export interface Ways {
  options: Parameters<typeof WayTray>[0]['options'];
  way: LiveWay;
}

interface ShellProps extends PartProps {
  view: ReviewView;
  reviewing: Reviewing;
  zoom: BoardZoom;
  percent: number;
  ways: Ways;
  /** "Button component", for the heading. */
  said: string;
  /** The top bar's menu, in place of screens. */
  choices: Choices;
  stage: ReactNode;
  panel: ReactNode;
  /** A sheet, as long as it is: the stage scrolls. */
  long?: boolean;
  /** `j` and `k` through the changes, where they are listed; else they walk the panel's list. */
  onStep?: (by: 1 | -1) => void;
}

/** The zoom of a part's stage, and its keys. */
export function usePartZoom(key: string) {
  const zoom = useBoardZoom(`compare ${key}`);
  useReviewKeys(zoom.keys);
  return zoom;
}

/** The panel's list, and j and k through the changes or the open section. */
function useList({ workspace, screen, onStep }: ShellProps) {
  const list = useDesignList({ workspace, screen: screen.id, current: '' });
  const step = onStep ?? list.steps?.onStep;
  useReviewKeys({ j: () => step?.(1), k: () => step?.(-1) });
  return onStep && list.steps ? { ...list, steps: { ...list.steps, keyless: true } } : list;
}

function useKeys({ reviewing, ways }: ShellProps) {
  const [params, change] = useQueryChange();
  const stop = () => change(stopComparing(params));
  const pick = (way: LiveWay) => change({ way: way === 'beside' ? undefined : way });
  useReviewKeys({
    t: () => reviewing.toggle('comments'),
    c: laidOver(ways.way) ? undefined : reviewing.newComment,
    b: moving(() => pick(nextMode(ways.options, ways.way) as LiveWay)),
    Escape: stop,
  });
  return { stop, pick };
}

function Dock(props: ShellProps & { chrome: ReturnType<typeof useStageChrome> }) {
  const { workspace, view, zoom, percent, ways, chrome } = props;
  const { stop, pick } = useKeys(props);
  return (
    <StageBar
      workspace={workspace}
      chrome={chrome}
      size={{ current: view.look.viewport.id }}
      zoom={{ zoom, scale: percent / 100 }}
      playing={undefined}
      compare={<CompareButton workspace={workspace} on onStop={stop} ways={<WayTray {...ways} onPick={pick} />} />}
      play={{ mode: 'comment', onMode: () => undefined, off: modesOff(ways.way) }}
    />
  );
}

export function PartShell(props: ShellProps) {
  const { workspace, screen, against, view, reviewing, zoom, said } = props;
  const chrome = useStageChrome();
  const list = useList(props);
  const { look, state } = view;
  return (
    <>
      <DesignTop
        workspace={workspace}
        view="review"
        screens={props.choices}
        against={against}
        at={{ key: `${screen.id}/${state.id}`, skin: look.skin.id, viewport: look.viewport.id }}
      >
        <TalkButtons
          comments={{
            count: reviewing.mine.filter((p) => isUnfixed(p.comment)).length,
            expanded: reviewing.panel === 'comments',
            onToggle: () => reviewing.toggle('comments'),
          }}
          findings={{ expanded: false, why: 'open a screen to check it', onToggle: () => undefined }}
        />
      </DesignTop>
      <main
        id="design-main"
        ref={zoom.rootRef}
        className={`rv-main dz-stage is-compare ${chrome.classOf(reviewing.panel !== 'none', zoom.panned || !!props.long)}`}
        data-top={(!!props.long && !zoom.panned) || undefined}
      >
        <h1 className="sr-only">{`${workspace.answer.project.name}: compare ${said}`}</h1>
        {props.stage}
      </main>
      {chrome.shown && (
        <DesignRailOf
          workspace={workspace}
          list={list}
          goneOpen={reviewing.panel === 'gone'}
          onGone={() => reviewing.setPanel(reviewing.panel === 'gone' ? 'comments' : 'gone')}
        />
      )}
      {props.panel}
      <Dock {...props} chrome={chrome} />
    </>
  );
}
