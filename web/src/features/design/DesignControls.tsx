/* The bottom bar of a design's Review (StageBar.tsx), with an agent editing now. */
import type { Mode } from '../../components/Modes.js';
import { conditionsIn } from './breakUi/link.js';
import { CompareButton } from './CompareButton.js';
import { StageBar } from './StageBar.js';
import type { BoardZoom } from './useBoardZoom.js';
import type { ReviewView } from './useReviewView.js';
import type { StageChrome } from './useStageChrome.js';
import type { Reviewing } from './useReviewing.js';
import { toMode, useQueryChange } from './view.js';
import type { ReadyWorkspace } from './workspace.js';

/** Agents editing now (decision 006), read only: on this screen, or on another named. */
function AgentActivity({ workspace, screen }: { workspace: ReadyWorkspace; screen: string }) {
  const locks = workspace.answer.editing;
  const lock = locks.find((l) => l.screen === screen) ?? locks[0];
  if (!lock) return null;
  const other = workspace.design.screens.find((s) => s.id === lock.screen);
  return (
    <span className="agent-seg" role="status">
      <span className="live-dot pulse" aria-hidden="true" />
      {lock.agent} editing
      {lock.screen !== screen ? <b>{other?.title ?? lock.screen}</b> : null}
    </span>
  );
}

const modeOf = ({ run, inspect }: Pick<ReviewView, 'run' | 'inspect'>): Mode =>
  run ? 'play' : inspect ? 'inspect' : 'comment';

export function DesignControls(props: {
  workspace: ReadyWorkspace;
  view: ReviewView;
  screen: string;
  /** The state on view, where the implementation would be compared. */
  state: string;
  zoom: BoardZoom;
  percent: number;
  chrome: StageChrome;
  reviewing: Reviewing;
}) {
  const { workspace, view, screen, state, zoom, percent, chrome, reviewing } = props;
  const { skin, viewport } = view.look;
  const [params] = useQueryChange();
  return (
    <StageBar
      workspace={workspace}
      chrome={chrome}
      size={{ current: viewport.id, on: conditionsIn(workspace.design, params) }}
      zoom={{ zoom, scale: percent / 100 }}
      compare={
        <CompareButton
          workspace={workspace}
          screen={screen}
          place={{ key: `${screen}/${state}`, skin: skin.id, viewport: viewport.id }}
        />
      }
      play={{
        mode: modeOf(view),
        // Right after a move, a comment starts where Play is, and keeps the move.
        onMode: (mode) => (mode === 'comment' && view.play.last ? reviewing.newComment() : view.change(toMode(mode))),
      }}
      playing={view.run ? view.play : undefined}
      note={workspace.answer.editing.length > 0 && <AgentActivity workspace={workspace} screen={screen} />}
    />
  );
}
