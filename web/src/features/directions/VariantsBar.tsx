/* The bottom bar of Compare on variants: a live stage's bar (design/StageBar.tsx) with the ways of
   comparing and the picks. */
import type { ReactNode } from 'react';
import type { Mode, Off } from '../../components/Modes.js';
import { CompareButton } from '../design/CompareButton.js';
import { StageBar, WayTray, type StageBarProps } from '../design/StageBar.js';
import type { BoardZoom } from '../design/useBoardZoom.js';
import type { StageChrome } from '../design/useStageChrome.js';
import { toMode } from '../design/view.js';
import type { ReadyWorkspace } from '../design/workspace.js';
import { liveModes, nextMode, type LiveWay } from '../review/compare/modes.js';
import { useReviewKeys } from '../review/useReviewKeys.js';
import type { VariantsView } from './useVariantsView.js';
import type { Reviewing } from '../design/useReviewing.js';
import type { Play } from '../design/usePlay.js';
import { moving } from '../../components/boardMoves.js';

/** The ways of comparing, which `b` steps. Swipe and Difference need a variant to lay over;
    `noOverlay` says why they are off where there is one. */
export function useTray(view: VariantsView, noOverlay = view.against ? '' : 'no variant changes this state') {
  const name = view.against?.name ?? 'the variant';
  const options = liveModes(
    {
      beside: 'today’s design and the variants side by side',
      alone: 'the one in focus alone',
      swipe: `today’s design on the left of the handle, ${name} on its right`,
      diff: `what differs between today’s design and ${name}, in red`,
    },
    noOverlay,
  );
  useReviewKeys({ b: moving(() => view.setWay(nextMode(options, view.way) as LiveWay)) });
  return <WayTray options={options} way={view.way} onPick={view.setWay} />;
}

const off = (mode: string, why: string): Off => ({ name: `${mode}: ${why}`, why });

/** What a press on a page does here, and why the other modes are off. */
function playOf(view: VariantsView, reviewing: Reviewing, play: Play): StageBarProps['play'] {
  const only = 'Swipe and Difference only compare';
  const modes: Partial<Record<Mode, Off>> = view.overlay
    ? { comment: off('Comment', only), inspect: off('Inspect', only), play: off('Play', only) }
    : { inspect: off('Inspect', 'Inspect works on today’s design') };
  const onMode = (mode: Mode) => {
    // Right after a move, a comment starts where Play is, and keeps the move.
    if (mode === 'comment' && play.last) return reviewing.newComment();
    if (mode !== 'play') return view.run ? view.stopPlay() : view.change(toMode(mode));
    if (!view.run) view.play();
  };
  const titles = { play: `Play ${view.direction?.name ?? 'today’s design'} (r)` };
  return { mode: view.run ? 'play' : 'comment', onMode, off: modes, titles };
}

export function VariantsBar(props: {
  workspace: ReadyWorkspace;
  view: VariantsView;
  chrome: StageChrome;
  zoom: BoardZoom;
  viewport: string;
  picks: ReactNode;
  reviewing: Reviewing;
  play: Play;
}) {
  const { workspace, view, chrome, zoom, viewport, picks, reviewing, play } = props;
  const ways = useTray(view);
  return (
    <StageBar
      workspace={workspace}
      chrome={chrome}
      size={{ current: viewport }}
      zoom={{ zoom, scale: zoom.shown }}
      compare={<CompareButton workspace={workspace} on onStop={view.stop} ways={ways} />}
      play={playOf(view, reviewing, play)}
      playing={view.run ? play : undefined}
      picks={picks}
    />
  );
}
