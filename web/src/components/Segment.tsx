/* The dock's controls, shared by screenshot Review and a design's views. */
import type { ReactNode } from 'react';
import { Mark } from './motion.js';
import { tip } from './HoverLabel.js';
import { Icon, type IconName } from './Icon.js';
import { ShortLabel } from './ShortLabel.js';

export interface Choice {
  key: string;
  label: string;
  title: string;
  pressed: boolean;
  disabled?: boolean;
  /** Why it cannot be chosen: off, but still in the tab order so the reason can be read. */
  why?: string | undefined;
  onPick: () => void;
  /** Shown instead of the label, which stays the accessible name. */
  icon?: IconName;
  /** The name under it while Show labels is on: the label for an icon, else none unless given. */
  short?: string;
}

const classOf = (c: Choice, mark: string | undefined) =>
  [c.icon && 'is-icon', mark && 'has-mark'].filter(Boolean).join(' ') || undefined;

/** Toggle buttons for one choice. `tray` draws them in a grey tray, the pressed one raised;
    `extra` follows the buttons inside the group. */
export function Segment(props: {
  label: string;
  choices: Choice[];
  tray?: boolean;
  extra?: ReactNode;
  /** The chosen one's mark slides to the next chosen, by this name. */
  mark?: string;
}) {
  const { label, choices, tray = false, extra, mark } = props;
  return (
    <div className={tray ? 'seg tray' : 'seg'} role="group" aria-label={label}>
      {choices.map((c) => (
        <button
          key={c.key}
          type="button"
          className={classOf(c, mark)}
          aria-label={c.icon ? c.label : undefined}
          {...tip(c.why ?? c.title)}
          aria-pressed={c.pressed}
          aria-disabled={c.why === undefined ? undefined : true}
          disabled={c.disabled}
          onClick={() => c.why === undefined && c.onPick()}
        >
          {mark && c.pressed && <Mark id={mark} />}
          {c.icon ? <Icon name={c.icon} /> : c.label}
          {(c.icon || c.short) && <ShortLabel text={c.short ?? c.label} />}
        </button>
      ))}
      {extra}
    </div>
  );
}

export const Sep = () => <span className="dock-sep" aria-hidden="true" />;
