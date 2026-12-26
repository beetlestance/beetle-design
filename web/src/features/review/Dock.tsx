import { useEffect, useRef, useState, type ReactNode } from 'react';
import { CompareControl } from '../../components/CompareControl.js';
import { CompareOff, PanelButton, ZoomGroup } from '../../components/DockParts.js';
import { tip } from '../../components/HoverLabel.js';
import { Segment, type Choice } from '../../components/Segment.js';
import { Modes, PICTURES } from '../../components/Modes.js';
import { ViewDock } from '../../components/ViewDock.js';
import { Icon, viewportIcon } from '../../components/Icon.js';
import { ShortLabel } from '../../components/ShortLabel.js';
import { NO_SHOTS, useSizes } from '../sides/sizes.js';
import type { ReviewModel, Shot } from './model.js';
import { BOARD_PREF, modeOfPref, nextMode, shownMode, type ModeOption } from './compare/modes.js';
import { stageModes } from './stageModes.js';
import type { CompareMode } from './compare/link.js';
import { shotAt, shotOfVariant, variantsOf } from './selection.js';
import type { Compare, Surround, ViewPrefs } from './useViewPrefs.js';
import { zoomPercent } from './zoom.js';

interface DockProps {
  model: ReviewModel;
  shot: Shot | undefined;
  prefs: ViewPrefs;
  onPrefs: (change: Partial<ViewPrefs>) => void;
  onShot: (shot: Shot) => void;
  onFocus: () => void;
  /** Focus mode is on: its button is pressed, and pressing it again leaves. */
  focused?: boolean | undefined;
  /** Unpinned and not wanted: the dock hides, leaving a handle, until hovered, focused or woken. */
  awake: boolean;
  /** Shows the hidden dock for a moment: a touch on it, which has no hover. */
  onWake?: (() => void) | undefined;
  /** While comparing: the tray compares with Before, or with the design. */
  tray?: Tray | undefined;
  onPanel?: (() => void) | undefined;
  /** Whether the side panel is on screen. */
  panelShown?: boolean | undefined;
  /** The icon before the ways of comparing: Compare with design, or stop comparing revisions. */
  lead?: ReactNode;
  /** While nothing is compared: what Compare starts, and, off, why it cannot. */
  start?: ReactNode;
  off?: ReactNode;
  /** After them: what the comparison says, or its own control. */
  status?: ReactNode;
  /** A free zoom (pinch, ⌘ + scroll, + and −): while it applies no size is pressed. */
  zoom?: number | undefined;
  /** The scale the pictures are drawn at, said after the sizes. */
  scale?: number | undefined;
}

type ShotProps = { model: ReviewModel; shot: Shot; onShot: (s: Shot) => void };

const picking =
  ({ model, shot, onShot }: ShotProps) =>
  (skin: string, viewport: string): Choice['onPick'] =>
  () => {
    const next = shotAt(model, shot, skin, viewport);
    if (next) onShot(next);
  };

/** The case's variant, where it has several. The theme is in the side panel. */
function VariantChoice({ model, shot, onShot }: ShotProps) {
  const variants = variantsOf(model, shot.case);
  if (variants.length < 2) return null;
  return (
    <select
      className="dock-select"
      aria-label="Variant"
      value={shot.variant}
      onChange={(event) => {
        const next = shotOfVariant(model, shot, event.target.value);
        if (next) onShot(next);
      }}
    >
      {variants.map((v) => (
        <option key={v} value={v}>
          {v || 'Base'}
        </option>
      ))}
    </select>
  );
}

function SizeChoices(props: ShotProps) {
  const { model, shot } = props;
  const pick = picking(props);
  const sizes = useSizes(model.viewports);
  const width = model.viewports.find((v) => v.id === shot.viewport)?.width;
  return (
    <>
      <Segment
        label="Viewport (v)"
        tray
        choices={sizes.map((v) => ({
          key: v.id,
          label: v.label,
          icon: viewportIcon(v.width),
          title: `${v.label} (v)`,
          pressed: v.id === shot.viewport,
          why: v.why ?? (shotAt(model, shot, shot.skin, v.id) ? undefined : NO_SHOTS),
          onPick: pick(shot.skin, v.id),
        }))}
      />
      {width !== undefined && <span className="dz-dim">{width} px</span>}
    </>
  );
}

/** The Comparison tray: its group label, the five choices and the one shown. */
export interface Tray {
  label: string;
  options: (Omit<ModeOption, 'key'> & { key: string })[];
  shown: string;
  onPick: (key: string) => void;
}

/** Not comparing, the tray compares the screenshot with its board (the stored choice). Only
    the ways it has are listed; with one there is nothing to choose, so there is no tray. */
function boardTray(model: ReviewModel, shot: Shot, prefs: ViewPrefs, onPrefs: DockProps['onPrefs']): Tray | undefined {
  const options = stageModes(model, shot);
  const usable = options.filter((o) => !o.disabled);
  if (usable.length < 2) return undefined;
  return {
    label: 'Comparison (b)',
    options: usable,
    shown: shownMode(options, modeOfPref(prefs.compare)),
    onPick: (mode) => onPrefs({ compare: BOARD_PREF[mode as CompareMode] }),
  };
}

/** The next board comparison that can show this shot, for `b`. */
export function nextCompare(model: ReviewModel, shot: Shot, current: Compare): Compare {
  const options = stageModes(model, shot);
  return BOARD_PREF[nextMode(options, shownMode(options, modeOfPref(current)))];
}

export const choicesOf = (tray: Tray): Choice[] =>
  tray.options.map((o) => ({
    key: o.key,
    label: o.label,
    icon: o.icon,
    title: o.title,
    disabled: o.disabled,
    pressed: o.key === tray.shown,
    onPick: () => tray.onPick(o.key),
  }));

/** The dock's Size group, none pressed while zoomed freely, then the scale the pictures are drawn
    at. */
function SizeChoice({ prefs, onPrefs, zoom, scale }: Pick<DockProps, 'prefs' | 'onPrefs' | 'zoom' | 'scale'>) {
  const shown = zoom ?? scale;
  return (
    <ZoomGroup
      size={prefs.size}
      free={zoom !== undefined}
      onPick={(size) => onPrefs({ size })}
      percent={shown === undefined ? undefined : zoomPercent(shown)}
    />
  );
}

/** A dock key shows an unpinned dock for a moment, so the change it made can be seen. */
export function useDockWake(): [boolean, () => void] {
  const [awake, setAwake] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);
  const wake = () => {
    setAwake(true);
    clearTimeout(timer.current);
    timer.current = setTimeout(() => setAwake(false), WAKE_MS);
  };
  return [awake, wake];
}

const WAKE_MS = 1500;
const SURROUND_CHOICES: [Surround, string][] = [
  ['dark', 'Dark surround (g)'],
  ['mid', 'Mid grey surround (g)'],
  ['light', 'Light surround (g)'],
];

/** The surround swatches, shared by Review and Matrix (decision 012: the reviewer chooses). */
export function Surrounds({ value, onPick }: { value: Surround; onPick: (surround: Surround) => void }) {
  return (
    <div className="swatches" role="group" aria-label="Surround (g)">
      {SURROUND_CHOICES.map(([key, label]) => (
        <button
          key={key}
          type="button"
          className={`sw sw-${key}`}
          {...tip(label)}
          aria-label={label}
          aria-pressed={value === key}
          onClick={() => onPick(key)}
        />
      ))}
      <ShortLabel text="Surround" />
    </div>
  );
}

const PinIcon = () => (
  <svg viewBox="0 0 24 24" className="ico" aria-hidden="true">
    <path d="M12 17v5M9 3h6l-1 7 4 4H6l4-4z" />
  </svg>
);

/** The dock's pin (`p`): pinned, it always shows; unpinned, it hides until wanted. */
function PinButton({ pinned, onPrefs }: { pinned: boolean; onPrefs: DockProps['onPrefs'] }) {
  return (
    <button
      type="button"
      className="icon-btn"
      aria-label="Pin the bar"
      aria-pressed={pinned}
      {...tip(pinned ? 'Unpin the bar (p): it hides until you point near it' : 'Pin the bar (p): always show it')}
      onClick={() => onPrefs({ dock: pinned ? 'auto' : 'pinned' })}
    >
      <PinIcon />
      <ShortLabel text="Pin" />
    </button>
  );
}

/** The view dock at the bottom of the canvas: what to show, how big, the surround and its pin.
    Unpinned, its zone reaches the bottom edge, so pointing there brings it back. */
export function Dock(props: DockProps) {
  const away = props.prefs.dock === 'auto' && !props.awake;
  const zone = useTouchWake(away, props.onWake);
  return (
    <div ref={zone} className={`rv-dock-zone ${away ? 'is-away' : ''}`} data-part="dock">
      <DockControls {...props} />
    </div>
  );
}

const noop = () => undefined;

/** A touch has no hover, so the first touch on the hidden dock shows it and does nothing else: the
    control under the finger, which could not be seen, is not pressed. Every touch keeps it awake. */
export function useTouchWake(away: boolean, onWake: (() => void) | undefined) {
  const zone = useRef<HTMLDivElement>(null);
  const state = useRef({ away, onWake, swallow: false });
  state.current.away = away;
  state.current.onWake = onWake;
  useEffect(() => {
    const el = zone.current;
    if (!el) return;
    const down = (event: PointerEvent) => {
      if (event.pointerType === 'mouse') return;
      const dock = el.querySelector('.rv-dock');
      state.current.swallow = state.current.away && dock !== null && getComputedStyle(dock).opacity === '0';
      state.current.onWake?.();
    };
    const click = (event: MouseEvent) => {
      if (!state.current.swallow) return;
      state.current.swallow = false;
      event.preventDefault();
      event.stopPropagation();
    };
    el.addEventListener('pointerdown', down, true);
    el.addEventListener('click', click, true);
    return () => {
      el.removeEventListener('pointerdown', down, true);
      el.removeEventListener('click', click, true);
    };
  }, []);
  return zone;
}

/** The dock while there is nothing to view (the revision loading, a case not in it): shown,
    dimmed and inert, as in the reference. */
export function IdleDock({ prefs }: { prefs: ViewPrefs }) {
  return (
    <div className="rv-dock-zone is-idle" data-part="dock" inert>
      <DockControls model={undefined} shot={undefined} prefs={prefs} onPrefs={noop} onShot={noop} onFocus={noop} />
    </div>
  );
}

export function FocusAndPin({
  pinned,
  onFocus,
  focused,
  onPrefs,
}: { pinned: boolean; onFocus: () => void } & Pick<DockProps, 'onPrefs' | 'focused'>) {
  return (
    <span className="dock-pair">
      <button
        type="button"
        className="icon-btn"
        aria-label="Focus mode"
        aria-pressed={focused === true}
        {...tip(focused ? 'Leave focus mode (f or Escape)' : 'Focus mode (f): the screenshot only')}
        onClick={onFocus}
      >
        <Icon name="focus" />
        <ShortLabel text="Focus" />
      </button>
      <PinButton pinned={pinned} onPrefs={onPrefs} />
    </span>
  );
}

/** Compare with the board (or a failed run's baseline): pressed while one of those ways is shown;
    off, the screenshot stands alone. */
function BoardCompare({ tray }: { tray: Tray }) {
  const on = tray.shown !== 'alone';
  const first = tray.options.find((o) => o.key !== 'alone' && !o.disabled);
  if (!first) return <CompareOff why="this screenshot has nothing to hold it against" />;
  return (
    <CompareControl
      on={on}
      button={
        <button
          type="button"
          className="icon-btn dock-compare"
          aria-label={on ? 'Stop comparing' : 'Compare'}
          aria-pressed={on}
          {...tip(on ? 'Stop comparing' : `Compare: ${first.label}`)}
          onClick={() => tray.onPick(on ? 'alone' : first.key)}
        >
          <Icon name="board" />
          <ShortLabel text="Compare" />
        </button>
      }
      ways={<Segment label={tray.label} tray choices={choicesOf(tray)} />}
    />
  );
}

/** The bar's Compare group: one icon until something is compared, then its ways growing to the
    right, against the design, Before, the board or the other theme. */
function CompareGroup(
  props: Pick<DockProps, 'lead' | 'start' | 'off' | 'status' | 'tray'> & { boards: Tray | undefined },
) {
  const { boards, tray, lead, start, off, status } = props;
  if (lead) {
    const ways = tray && <Segment label={tray.label} tray choices={choicesOf(tray)} />;
    return (
      <>
        <CompareControl on={tray !== undefined} button={lead} ways={ways} />
        {status}
      </>
    );
  }
  // A board or both themes on the stage is a comparison already: its ways, and the icon stops it.
  if (boards && (boards.shown !== 'alone' || !start)) return <BoardCompare tray={boards} />;
  return start ?? off ?? <CompareOff why="there is nothing to compare this screenshot with" />;
}

/** Stops comparing revisions: the pressed icon before the ways of comparing. */
export function StopComparing({ before, onStop }: { before: string; onStop: () => void }) {
  return (
    <button
      type="button"
      className="icon-btn dock-compare"
      aria-label={`Stop comparing with ${before}`}
      aria-pressed
      {...tip('Stop comparing')}
      onClick={onStop}
    >
      <Icon name="board" />
      <ShortLabel text="Compare" />
    </button>
  );
}

/** Zoom and surround. */
function lookGroups({ prefs, onPrefs, zoom, scale }: Pick<DockProps, 'prefs' | 'onPrefs' | 'zoom' | 'scale'>) {
  return {
    zoom: <SizeChoice prefs={prefs} onPrefs={onPrefs} zoom={zoom} scale={scale} />,
    surround: <Surrounds value={prefs.surround} onPick={(surround) => onPrefs({ surround })} />,
  };
}

function DockControls(props: Omit<DockProps, 'model' | 'awake'> & { model: ReviewModel | undefined }) {
  const { model, shot, prefs, onPrefs, onShot, onFocus, tray } = props;
  const boards = tray ? undefined : shot && model && boardTray(model, shot, prefs, onPrefs);
  const on = shot && model ? { model, shot, onShot } : undefined;
  return (
    <ViewDock
      groups={{
        panel: props.onPanel && <PanelButton shown={props.panelShown} onToggle={props.onPanel} />,
        size: on && <SizeChoices {...on} />,
        ...lookGroups(props),
        view: (
          <FocusAndPin pinned={prefs.dock === 'pinned'} focused={props.focused} onFocus={onFocus} onPrefs={onPrefs} />
        ),
        compare: <CompareGroup {...props} boards={boards} />,
        // A press on a screenshot always comments.
        play: <Modes mode="comment" onMode={noop} off={PICTURES} />,
        // After the controls both sides share, so that they stand where they do on a design.
        note: on && variantsOf(on.model, on.shot.case).length > 1 && <VariantChoice {...on} />,
      }}
    />
  );
}
