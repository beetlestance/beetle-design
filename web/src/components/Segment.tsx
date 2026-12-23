/* The dock's controls, shared by screenshot Review and a design's views. */
import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { tip } from './HoverLabel.js';
import { Icon, type IconName } from './Icon.js';
import { ShortLabel } from './ShortLabel.js';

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

/** The narrow dock scrolls sideways inside its pill: the edge with more to see fades. */
export function useScrollFade() {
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
