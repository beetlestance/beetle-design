/* The bottom bar of a design's Review: the side panel, sizes, zoom, surround, focus and pin,
   Compare, Run, and an agent editing now. */
import { useSizes } from '../sides/sizes.js';
import { PanelButton } from '../../components/DockParts.js';
import { tip } from '../../components/HoverLabel.js';
import { Icon, viewportIcon } from '../../components/Icon.js';
import { Segment } from '../../components/Segment.js';
import { ShortLabel } from '../../components/ShortLabel.js';
import { FocusAndPin, Surrounds } from '../review/Dock.js';
import { conditionsIn } from './breakUi/link.js';
import { CompareButton } from './CompareButton.js';
import type { ConditionId } from './breaking/findings.js';
import { DesignDock } from './DesignDock.js';
import { SizeGroup } from './SizeGroup.js';
import type { BoardZoom } from './useBoardZoom.js';
import type { ReviewView } from './useReviewView.js';
import type { StageChrome } from './useStageChrome.js';
import { useQueryChange } from './view.js';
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

export function SizeChoices(props: {
  workspace: ReadyWorkspace;
  current: string;
  /** What the screen is looked at under: at 320 px none of the sizes is the one on view. */
  on?: readonly ConditionId[] | undefined;
}) {
  const { workspace, current, on = [] } = props;
  const [, change] = useQueryChange();
  const { viewports } = workspace.design.file;
  const width = viewports.find((v) => v.id === current)?.width;
  const narrow = on.includes('320');
  const sizes = useSizes(viewports);
  return (
    <>
      <Segment
        label="Viewport (v)"
        tray
        choices={sizes.map((v) => ({
          key: v.id,
          label: v.label,
          icon: viewportIcon(v.width),
          title: `${v.label} (v): ${v.width} px`,
          pressed: v.id === current && !narrow,
          why: v.why,
          onPick: () => change({ vp: v.id, at: undefined }),
        }))}
      />
      <span className="dz-dim">{narrow ? 320 : width} px</span>
    </>
  );
}

export function Run({ view }: { view: Pick<ReviewView, 'run' | 'change'> }) {
  return (
    <button
      type="button"
      className="icon-btn dz-run"
      aria-label="Run the prototype"
      aria-pressed={view.run}
      {...tip(view.run ? 'Stop running: Escape goes back to the default state' : 'Run the prototype')}
      onClick={() => view.change({ run: view.run ? undefined : '1' })}
    >
      <Icon name="play" />
      <ShortLabel text="Run" />
    </button>
  );
}

export function DesignControls(props: {
  workspace: ReadyWorkspace;
  view: ReviewView;
  screen: string;
  /** The state on view, where the implementation would be compared. */
  state: string;
  zoom: BoardZoom;
  percent: number;
  chrome: StageChrome;
}) {
  const { workspace, view, screen, state, zoom, percent, chrome } = props;
  const { skin, viewport } = view.look;
  const { prefs, setPrefs } = chrome;
  const [params] = useQueryChange();
  const on = conditionsIn(workspace.design, params);
  return (
    <>
      <DesignDock
        away={chrome.away}
        onWake={chrome.wake}
        groups={{
          panel: <PanelButton shown={chrome.shown} onToggle={chrome.togglePanel} />,
          size: <SizeChoices workspace={workspace} current={view.look.viewport.id} on={on} />,
          zoom: <SizeGroup zoom={zoom} scale={percent / 100} />,
          surround: <Surrounds value={prefs.surround} onPick={(surround) => setPrefs({ surround })} />,
          view: (
            <FocusAndPin pinned={prefs.dock === 'pinned'} onFocus={() => chrome.setFocus(true)} onPrefs={setPrefs} />
          ),
          compare: (
            <CompareButton
              workspace={workspace}
              screen={screen}
              place={{ key: `${screen}/${state}`, skin: skin.id, viewport: viewport.id }}
            />
          ),
          play: <Run view={view} />,
          note: workspace.answer.editing.length > 0 && <AgentActivity workspace={workspace} screen={screen} />,
        }}
      />
      {chrome.exit}
    </>
  );
}
