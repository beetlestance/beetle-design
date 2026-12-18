import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { tip } from '../../components/HoverLabel.js';
import { Icon, viewportIcon, type IconName } from '../../components/Icon.js';
import { ShortLabel } from '../../components/ShortLabel.js';
import type { ReviewModel, Shot } from './model.js';
import { BOARD_PREF, modeOfPref, nextMode, shownMode, type ModeOption } from './compare/modes.js';
import { stageModes } from './stageModes.js';
import type { CompareMode } from './compare/link.js';
import { shotAt, shotOfVariant, variantsOf } from './selection.js';
import type { Compare, Size, Surround, ViewPrefs } from './useViewPrefs.js';
import { zoomPercent } from './zoom.js';

interface DockProps {
  model: ReviewModel;
  shot: Shot | undefined;
  prefs: ViewPrefs;
  onPrefs: (change: Partial<ViewPrefs>) => void;
  onShot: (shot: Shot) => void;
  onFocus: () => void;
  /** Unpinned and not wanted: the dock hides, leaving a handle, until hovered, focused or woken. */
  awake: boolean;
  /** Shows the hidden dock for a moment: a touch on it, which has no hover. */
  onWake?: (() => void) | undefined;
  /** While comparing: the tray compares with Before. */
  tray?: Tray | undefined;
  /** A free zoom (pinch, ⌘ + scroll, + and −): its percentage stands in for the pressed size. */
  zoom?: number | undefined;
}

export interface Choice {
  key: string;
  label: string;
  title: string;
  pressed: boolean;
  disabled?: boolean;
  onPick: () => void;
  /** Shown instead of the label, which stays the accessible name. */
  icon?: IconName;
  /** The name under it while Show labels is on: the label for an icon, else none unless given. */
  short?: string;
}

/** Toggle buttons for one choice. `tray` draws them in a grey tray, the pressed one raised;
    `extra` follows the buttons inside the group. */
export function Segment(props: { label: string; choices: Choice[]; tray?: boolean; extra?: ReactNode }) {
  const { label, choices, tray = false, extra } = props;
  return (
    <div className={tray ? 'seg tray' : 'seg'} role="group" aria-label={label}>
      {choices.map((c) => (
        <button
          key={c.key}
          type="button"
          className={c.icon ? 'is-icon' : undefined}
          aria-label={c.icon ? c.label : undefined}
          {...tip(c.title)}
          aria-pressed={c.pressed}
          disabled={c.disabled}
          onClick={c.onPick}
        >
          {c.icon ? <Icon name={c.icon} /> : c.label}
          {(c.icon || c.short) && <ShortLabel text={c.short ?? c.label} />}
        </button>
      ))}
      {extra}
    </div>
  );
}

export const Sep = () => <span className="dock-sep" aria-hidden="true" />;

function ShotChoices({
  model,
  shot,
  onShot,
}: {
  model: ReviewModel;
  shot: Shot;
  onShot: (s: Shot) => void;
}): ReactNode {
  const pick =
    (skin: string, viewport: string): Choice['onPick'] =>
    () => {
      const next = shotAt(model, shot, skin, viewport);
      if (next) onShot(next);
    };
  const variants = variantsOf(model, shot.case);
  return (
    <>
      <Segment
        label="Skin (s)"
        tray
        choices={model.skins.map((s) => ({
          key: s.id,
          label: s.label,
          title: `${s.label} skin (s)`,
          pressed: s.id === shot.skin,
          disabled: !shotAt(model, shot, s.id, shot.viewport),
          onPick: pick(s.id, shot.viewport),
        }))}
      />
      <Segment
        label="Viewport (v)"
        tray
        choices={model.viewports.map((v) => ({
          key: v.id,
          label: v.label,
          icon: viewportIcon(v.width),
          title: `${v.label} (v)`,
          pressed: v.id === shot.viewport,
          disabled: !shotAt(model, shot, shot.skin, v.id),
          onPick: pick(shot.skin, v.id),
        }))}
      />
      {variants.length > 1 && (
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
      )}
    </>
  );
}

/** The Comparison tray: its group label, the five choices and the one shown. */
export interface Tray {
  label: string;
  options: ModeOption[];
  shown: CompareMode;
  onPick: (mode: CompareMode) => void;
}

/** Not comparing, the tray compares the screenshot with its board (the stored choice). */
function boardTray(model: ReviewModel, shot: Shot, prefs: ViewPrefs, onPrefs: DockProps['onPrefs']): Tray {
  const options = stageModes(model, shot);
  return {
    label: 'Comparison (b)',
    options,
    shown: shownMode(options, modeOfPref(prefs.compare)),
    onPick: (mode) => onPrefs({ compare: BOARD_PREF[mode] }),
  };
}

/** The next board comparison that can show this shot, for `b`. */
export function nextCompare(model: ReviewModel, shot: Shot, current: Compare): Compare {
  const options = stageModes(model, shot);
  return BOARD_PREF[nextMode(options, shownMode(options, modeOfPref(current)))];
}

const choicesOf = (tray: Tray): Choice[] =>
  tray.options.map((o) => ({
    key: o.key,
    label: o.label,
    icon: o.icon,
    title: o.title,
    disabled: o.disabled,
    pressed: o.key === tray.shown,
    onPick: () => tray.onPick(o.key),
  }));

const SIZE_CHOICES: [Size, string, string, IconName | undefined][] = [
  ['fit', 'Fit', 'Fit (0): the whole screenshot', 'fit'],
  ['width', 'Width', 'Width: fit to the width', 'width'],
  ['actual', '1:1', 'Actual size, 1:1 (Shift+0)', undefined],
];

/** The dock's Size group: Fit, Width and 1:1, and while zoomed freely its percentage, with no
    size pressed. A size snaps back. */
function SizeChoice({ prefs, onPrefs, zoom }: Pick<DockProps, 'prefs' | 'onPrefs' | 'zoom'>) {
  return (
    <Segment
      label="Size"
      tray
      choices={SIZE_CHOICES.map(([key, label, title, icon]) => ({
        key,
        label,
        title,
        ...(icon ? { icon } : { short: 'Actual' }),
        pressed: zoom === undefined && prefs.size === key,
        onPick: () => onPrefs({ size: key }),
      }))}
      extra={
        zoom !== undefined && (
          <span className="dock-zoom" role="status" aria-label={`Zoom ${zoomPercent(zoom)}`}>
            {zoomPercent(zoom)}
          </span>
        )
      }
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
      aria-label="Pin the dock"
      aria-pressed={pinned}
      {...tip(pinned ? 'Unpin the dock (p): it hides until you point near it' : 'Pin the dock (p): always show it')}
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

/** The narrow dock scrolls sideways inside its pill: the edge with more to see fades. */
function useScrollFade() {
  const ref = useRef<HTMLDivElement>(null);
  const [fade, setFade] = useState<'start' | 'end' | 'both' | undefined>();
  const update = useCallback(() => {
    const el = ref.current;
    if (!el) return;
    const start = el.scrollLeft > 1;
    const end = el.scrollLeft + el.clientWidth < el.scrollWidth - 1;
    setFade(start && end ? 'both' : start ? 'start' : end ? 'end' : undefined);
  }, []);
  useEffect(() => {
    update();
    const el = ref.current;
    if (!el || typeof ResizeObserver === 'undefined') return undefined;
    const watch = new ResizeObserver(update);
    watch.observe(el);
    for (const child of el.children) watch.observe(child);
    return () => watch.disconnect();
  }, [update]);
  return { ref, fade, update };
}

/** A touch has no hover, so the first touch on the hidden dock shows it and does nothing else: the
    control under the finger, which could not be seen, is not pressed. Every touch keeps it awake. */
function useTouchWake(away: boolean, onWake: (() => void) | undefined) {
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

function DockControls(props: Omit<DockProps, 'model' | 'awake'> & { model: ReviewModel | undefined }) {
  const { model, shot, prefs, onPrefs, onShot, onFocus, tray } = props;
  const compare = tray ?? (shot && model && boardTray(model, shot, prefs, onPrefs));
  const scroll = useScrollFade();
  return (
    <div className="rv-dock" role="group" aria-label="View">
      <div ref={scroll.ref} className="dock-scroll" data-fade={scroll.fade} onScroll={scroll.update}>
        {shot && model && <ShotChoices model={model} shot={shot} onShot={onShot} />}
        {shot && <Sep />}
        {compare && <Segment label={compare.label} tray choices={choicesOf(compare)} />}
        {compare && <Sep />}
        <SizeChoice prefs={prefs} onPrefs={onPrefs} zoom={props.zoom} />
        <Surrounds value={prefs.surround} onPick={(surround) => onPrefs({ surround })} />
        <Sep />
        <button
          type="button"
          className="icon-btn"
          aria-label="Focus"
          {...tip('Focus mode (f): the screenshot only')}
          onClick={onFocus}
        >
          <Icon name="focus" />
          <ShortLabel text="Focus" />
        </button>
        <PinButton pinned={prefs.dock === 'pinned'} onPrefs={onPrefs} />
      </div>
    </div>
  );
}
