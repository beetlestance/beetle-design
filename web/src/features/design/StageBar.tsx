/* The bottom bar of every live design stage: Review, Compare with an earlier version and Compare on
   variants. The groups such a stage always has are required, so that leaving one out does not
   compile; one that does not apply is passed off, with its reason. */
import type { ReactElement, ReactNode } from 'react';
import { FloatingBar } from '../../components/FloatingBar.js';
import { PanelButton } from '../../components/DockParts.js';
import { viewportIcon } from '../../components/Icon.js';
import { Modes, type Mode, type Off } from '../../components/Modes.js';
import { Segment, Sep } from '../../components/Segment.js';
import { choicesOf, FocusAndPin, Surrounds } from '../review/Dock.js';
import type { LiveWay, ModeOption } from '../review/compare/modes.js';
import { useSizes } from '../sides/sizes.js';
import type { ConditionId } from './breaking/findings.js';
import { DesignDock } from './DesignDock.js';
import { MoveGroup, PlayGroup } from './PlayControls.js';
import { SizeGroup } from './SizeGroup.js';
import type { BoardZoom } from './useBoardZoom.js';
import type { StageChrome } from './useStageChrome.js';
import type { Play } from './usePlay.js';
import { useQueryChange } from './view.js';
import type { ReadyWorkspace } from './workspace.js';

function SizeChoices(props: {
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

/** The ways of comparing, beside the Compare button that stops. */
export function WayTray(props: { options: ModeOption[]; way: LiveWay; onPick: (way: LiveWay) => void }) {
  const { options, way, onPick } = props;
  const tray = { label: 'Comparison (b)', options, shown: way, onPick: (key: string) => onPick(key as LiveWay) };
  return <Segment label={tray.label} tray choices={choicesOf(tray)} />;
}

export interface StageBarProps {
  workspace: ReadyWorkspace;
  /** The side panel, the surround, Focus and Pin. */
  chrome: StageChrome;
  size: { current: string; on?: readonly ConditionId[] | undefined };
  zoom: { zoom: BoardZoom; scale: number | undefined };
  compare: ReactElement;
  /** What a press on the page does. */
  play: {
    mode: Mode;
    onMode: (mode: Mode) => void;
    off?: Partial<Record<Mode, Off>> | undefined;
    titles?: Partial<Record<Mode, string>> | undefined;
  };
  /** Play, while it is on; undefined otherwise. */
  playing: Play | undefined;
  /** Compare on variants: the screens picked. */
  picks?: ReactNode;
  /** Status, such as an agent editing. */
  note?: ReactNode;
}

/** Play's controls, over its button. */
function PlayBar({ play }: { play: Play }) {
  return (
    <FloatingBar anchor='.is-play [aria-pressed="true"]' label="Play controls" buttons>
      <PlayGroup play={play} />
      {play.last && (
        <>
          <Sep />
          <MoveGroup play={play} />
        </>
      )}
    </FloatingBar>
  );
}

export function StageBar(props: StageBarProps) {
  const { workspace, chrome, size, zoom, compare, play, playing, picks, note } = props;
  const { prefs, setPrefs } = chrome;
  return (
    <DesignDock
      away={chrome.away}
      onWake={chrome.wake}
      float={playing && <PlayBar play={playing} />}
      groups={{
        panel: <PanelButton shown={chrome.shown} onToggle={chrome.togglePanel} />,
        size: <SizeChoices workspace={workspace} {...size} />,
        zoom: <SizeGroup {...zoom} />,
        surround: <Surrounds value={prefs.surround} onPick={(surround) => setPrefs({ surround })} />,
        view: (
          <FocusAndPin
            pinned={prefs.dock === 'pinned'}
            focused={chrome.focus}
            onFocus={() => chrome.setFocus(!chrome.focus)}
            onPrefs={setPrefs}
          />
        ),
        picks,
        compare,
        play: <Modes {...play} />,
        note,
      }}
    />
  );
}
