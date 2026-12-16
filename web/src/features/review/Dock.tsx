import type { ReactNode } from 'react';
import { tip } from '../../components/HoverLabel.js';
import { Icon, viewportIcon, type IconName } from '../../components/Icon.js';
import type { ReviewModel, Shot } from './model.js';
import { otherSkin, shotAt, shotOfVariant, variantsOf } from './selection.js';
import { shownCompare } from './Stage.js';
import type { Compare, Size, Surround, ViewPrefs } from './useViewPrefs.js';

interface DockProps {
  model: ReviewModel;
  shot: Shot | undefined;
  prefs: ViewPrefs;
  onPrefs: (change: Partial<ViewPrefs>) => void;
  onShot: (shot: Shot) => void;
  onFocus: () => void;
  /** Unpinned and not wanted: the dock hides, leaving a handle, until hovered, focused or woken. */
  awake: boolean;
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
}

/** Toggle buttons for one choice. `tray` draws them in a grey tray, the pressed one raised. */
export function Segment({ label, choices, tray = false }: { label: string; choices: Choice[]; tray?: boolean }) {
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
        </button>
      ))}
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

function compareChoices(model: ReviewModel, shot: Shot, prefs: ViewPrefs, onPrefs: DockProps['onPrefs']): Choice[] {
  const shown = shownCompare(model, shot, prefs.compare);
  const hasBoard = model.board(shot.case, shot.viewport) !== undefined;
  const hasOther = otherSkin(model, shot) !== undefined;
  const modes: [Compare, string, IconName, string, boolean][] = [
    [
      'board',
      'With board',
      'board',
      hasBoard ? 'With board (b): beside its board' : 'With board: no board for this viewport',
      !hasBoard,
    ],
    ['shot', 'Alone', 'alone', 'Alone (b): the screenshot alone', false],
    [
      'skins',
      'Both skins',
      'skins',
      hasOther ? 'Both skins (b): beside the other skin' : 'Both skins: no other skin for this shot',
      !hasOther,
    ],
  ];
  return modes.map(([key, label, icon, title, disabled]) => ({
    key,
    label,
    icon,
    title,
    disabled,
    pressed: shown === key,
    onPick: () => onPrefs({ compare: key }),
  }));
}

const SIZE_CHOICES: [Size, string, string, IconName | undefined][] = [
  ['fit', 'Fit', 'Fit: the whole screenshot', 'fit'],
  ['width', 'Width', 'Width: fit to the width', 'width'],
  ['actual', '1:1', 'Actual size, 1:1', undefined],
];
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
    </button>
  );
}

/** The view dock at the bottom of the canvas: what to show, how big, the surround and its pin.
    Unpinned, its zone reaches the bottom edge, so pointing there brings it back. */
export function Dock(props: DockProps) {
  const away = props.prefs.dock === 'auto' && !props.awake;
  return (
    <div className={`rv-dock-zone ${away ? 'is-away' : ''}`} data-part="dock">
      <DockControls {...props} />
    </div>
  );
}

function DockControls({ model, shot, prefs, onPrefs, onShot, onFocus }: DockProps) {
  return (
    <div className="rv-dock" role="group" aria-label="View">
      {shot && <ShotChoices model={model} shot={shot} onShot={onShot} />}
      {shot && <Sep />}
      {shot && <Segment label="Comparison (b)" tray choices={compareChoices(model, shot, prefs, onPrefs)} />}
      {shot && <Sep />}
      <Segment
        label="Size"
        tray
        choices={SIZE_CHOICES.map(([key, label, title, icon]) => ({
          key,
          label,
          title,
          ...(icon && { icon }),
          pressed: prefs.size === key,
          onPick: () => onPrefs({ size: key }),
        }))}
      />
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
      </button>
      <PinButton pinned={prefs.dock === 'pinned'} onPrefs={onPrefs} />
    </div>
  );
}
