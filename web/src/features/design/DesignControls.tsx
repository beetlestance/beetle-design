/* The bottom bar of a design's Review: the side panel, sizes, zoom, surround, focus and pin,
   Compare, Run, and an agent editing now. */
import { CompareControl } from '../../components/CompareControl.js';
import { tip } from '../../components/HoverLabel.js';
import { Icon, viewportIcon } from '../../components/Icon.js';
import { Segment } from '../../components/Segment.js';
import { ShortLabel } from '../../components/ShortLabel.js';
import { bySize } from '../../components/ViewDock.js';
import { FocusAndPin, Surrounds } from '../review/Dock.js';
import { ConditionMenu } from './breakUi/ConditionMenu.js';
import { conditionsIn } from './breakUi/link.js';
import type { ConditionId } from './breaking/findings.js';
import { DesignDock } from './DesignDock.js';
import { SizeGroup } from './SizeGroup.js';
import type { BoardZoom } from './useBoardZoom.js';
import type { ReviewView } from './useReviewView.js';
import type { StageChrome } from './useStageChrome.js';
import { useQueryChange } from './view.js';
import { labelOfId, type Version } from './versions.js';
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

export function PanelButton({ chrome }: { chrome: Pick<StageChrome, 'shown' | 'togglePanel'> }) {
  return (
    <button
      type="button"
      className="icon-btn"
      aria-label="Side panel"
      aria-pressed={chrome.shown}
      {...tip(chrome.shown ? 'Hide the side panel' : 'Show the side panel')}
      onClick={chrome.togglePanel}
    >
      <Icon name="panel" />
      <ShortLabel text="Panel" />
    </button>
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
  return (
    <>
      <Segment
        label="Viewport (v)"
        tray
        choices={bySize(viewports).map((v) => ({
          key: v.id,
          label: v.label,
          icon: viewportIcon(v.width),
          title: `${v.label} (v): ${v.width} px`,
          pressed: v.id === current && !narrow,
          onPick: () => change({ vp: v.id, at: undefined }),
        }))}
      />
      <span className="dz-dim">{narrow ? 320 : width} px</span>
    </>
  );
}

/** The named version before the one on view, which Compare holds it against. */
export const earlierThan = (versions: readonly Version[], shown: Version) =>
  versions.find((v) => v.name !== null && v.seq < shown.seq);

/** The version this one is held against from the bar: none in a direction, or before a second name. */
const before = ({ answer, version, direction }: ReadyWorkspace) =>
  direction ? undefined : earlierThan(answer.versions, version)?.id;

/** Compare: filled while comparing. Without an earlier named version there is nothing to hold. */
export function CompareButton({ workspace, against }: { workspace: ReadyWorkspace; against: string | undefined }) {
  const [, change] = useQueryChange();
  const { answer } = workspace;
  const other = against ?? before(workspace);
  if (other === undefined) return null;
  const on = against !== undefined;
  const said = on ? 'Stop comparing (Escape)' : 'Compare';
  return (
    <CompareControl
      on={on}
      button={
        <button
          type="button"
          className="icon-btn dock-compare"
          aria-label={on ? 'Stop comparing' : `Compare with ${labelOfId(answer.versions, other)}`}
          aria-pressed={on}
          {...tip(said)}
          onClick={() => change({ against: on ? undefined : other, sel: undefined }, false)}
        >
          <Icon name="board" />
          <ShortLabel text="Compare" />
        </button>
      }
    />
  );
}

function Run({ view }: { view: ReviewView }) {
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
  zoom: BoardZoom;
  percent: number;
  chrome: StageChrome;
}) {
  const { workspace, view, screen, zoom, percent, chrome } = props;
  const { prefs, setPrefs } = chrome;
  const [params] = useQueryChange();
  const on = conditionsIn(workspace.design, params);
  return (
    <>
      <DesignDock
        away={chrome.away}
        onWake={chrome.wake}
        groups={{
          panel: <PanelButton chrome={chrome} />,
          size: (
            <>
              <SizeChoices workspace={workspace} current={view.look.viewport.id} on={on} />
              <ConditionMenu design={workspace.design} picked={view.look.viewport.width} on={on} />
            </>
          ),
          zoom: <SizeGroup zoom={zoom} scale={percent / 100} />,
          surround: <Surrounds value={prefs.surround} onPick={(surround) => setPrefs({ surround })} />,
          view: (
            <FocusAndPin pinned={prefs.dock === 'pinned'} onFocus={() => chrome.setFocus(true)} onPrefs={setPrefs} />
          ),
          compare: before(workspace) && <CompareButton workspace={workspace} against={undefined} />,
          play: <Run view={view} />,
          note: workspace.answer.editing.length > 0 && <AgentActivity workspace={workspace} screen={screen} />,
        }}
      />
      {chrome.exit}
    </>
  );
}
