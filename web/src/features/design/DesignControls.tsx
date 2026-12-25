/* The bottom bar of a design's Review: theme and content, sizes, zoom, Run, and an agent
   editing now. */
import { tip } from '../../components/HoverLabel.js';
import { Icon, viewportIcon } from '../../components/Icon.js';
import { Segment } from '../../components/Segment.js';
import { ShortLabel } from '../../components/ShortLabel.js';
import { bySize } from '../../components/ViewDock.js';
import { DesignDock } from './DesignDock.js';
import type { ReviewView } from './DesignReview.js';
import { SizeGroup } from './SizeGroup.js';
import type { Tried } from './trying/link.js';
import type { BoardZoom } from './useBoardZoom.js';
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

/** In place of the content profiles while one value is changed. */
function TriedValue({ tried, onClose }: { tried: Tried; onClose: () => void }) {
  return (
    <span className="dz-triedvalue">
      {tried.field.name} · {tried.label}
      <button
        type="button"
        className="icon-btn"
        aria-label="Back to the content as designed"
        {...tip('Back to the content as designed')}
        onClick={onClose}
      >
        <span aria-hidden="true">×</span>
      </button>
    </span>
  );
}

type ControlsProps = {
  workspace: ReadyWorkspace;
  view: ReviewView;
  screen: string;
  zoom: BoardZoom;
  percent: number;
  onStates: () => void;
};

/** The theme, then the content profiles or the one value on the page. */
function LookChoices({ workspace, view }: Pick<ControlsProps, 'workspace' | 'view'>) {
  const { file } = workspace.design;
  const { skin, profile } = view.look;
  return (
    <>
      <Segment
        label="Skin (s)"
        tray
        choices={file.skins.map((s) => ({
          key: s.id,
          label: s.label,
          title: `${s.label} skin (s)`,
          pressed: s.id === skin.id,
          onPick: () => view.change({ skin: s.id }),
        }))}
      />
      {view.tried ? (
        <TriedValue tried={view.tried} onClose={() => view.change({ try: undefined })} />
      ) : (
        <Segment
          label="Content profile"
          tray
          choices={file.profiles.map((p) => ({
            key: p.id,
            label: p.label,
            title: `${p.label} content`,
            pressed: p.id === profile.id,
            onPick: () => view.change({ profile: p.id }),
          }))}
        />
      )}
    </>
  );
}

function SizeChoices({ workspace, view }: Pick<ControlsProps, 'workspace' | 'view'>) {
  const { viewport } = view.look;
  return (
    <>
      <Segment
        label="Viewport (v)"
        tray
        choices={bySize(workspace.design.file.viewports).map((v) => ({
          key: v.id,
          label: v.label,
          icon: viewportIcon(v.width),
          title: `${v.label} (v): ${v.width} px`,
          pressed: v.id === viewport.id,
          onPick: () => view.change({ vp: v.id }),
        }))}
      />
      <span className="dz-dim">{viewport.width} px</span>
    </>
  );
}

export function DesignControls({ workspace, view, screen, zoom, percent, onStates }: ControlsProps) {
  const locked = workspace.answer.editing.length > 0;
  return (
    <DesignDock
      groups={{
        panel: (
          <button type="button" className="dock-btn dz-narrow" onClick={onStates}>
            States
          </button>
        ),
        look: <LookChoices workspace={workspace} view={view} />,
        size: <SizeChoices workspace={workspace} view={view} />,
        zoom: <SizeGroup zoom={zoom} scale={percent / 100} />,
        play: (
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
        ),
        note: locked && <AgentActivity workspace={workspace} screen={screen} />,
      }}
    />
  );
}
