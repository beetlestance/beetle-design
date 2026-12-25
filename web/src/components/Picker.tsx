/* A drop button: what is chosen, and a menu of the other choices. The menu floats over the page,
   so a row in a scrolling list cannot cut it off. */
import { useEffect, useState, type CSSProperties } from 'react';
import { Icon } from './Icon.js';
import { usePopup } from './usePopup.js';

export interface Option<T extends string> {
  value: T;
  name: string;
  help?: string;
  /** Why it cannot be chosen. */
  off?: string | undefined;
}

interface Props<T extends string> {
  /** What is being chosen, for the button's accessible name. */
  label: string;
  value: T;
  options: readonly Option<T>[];
  onPick: (value: T, button: HTMLElement) => void;
  className?: string | undefined;
}

const GAP = 6;

/** Under the button, or over it where there is more room there; never past the window's edge. */
function placeUnder(button: HTMLElement): CSSProperties {
  const at = button.getBoundingClientRect();
  const width = Math.min(320, window.innerWidth - 32);
  const left = Math.max(16, Math.min(at.left, window.innerWidth - width - 16));
  const below = window.innerHeight - at.bottom - GAP - 16;
  const over = at.top - GAP - 16;
  return below >= Math.min(260, over)
    ? { left, width, top: at.bottom + GAP, maxHeight: below }
    : { left, width, bottom: window.innerHeight - at.top + GAP, maxHeight: over };
}

/** A floating menu does not follow the page: scrolling anything but the menu closes it. */
function useCloseOnScroll({ open, setOpen, menu }: ReturnType<typeof usePopup>) {
  useEffect(() => {
    if (!open) return undefined;
    const shut = (event: Event) => {
      if (!(event.target instanceof Node && menu.current?.contains(event.target))) setOpen(false);
    };
    window.addEventListener('scroll', shut, true);
    window.addEventListener('resize', shut);
    return () => {
      window.removeEventListener('scroll', shut, true);
      window.removeEventListener('resize', shut);
    };
  }, [open, setOpen, menu]);
}

export function Picker<T extends string>({ label, value, options, onPick, className }: Props<T>) {
  const popup = usePopup();
  const [place, setPlace] = useState<CSSProperties>({});
  useCloseOnScroll(popup);
  const current = options.find((option) => option.value === value)?.name ?? value;
  const toggle = () => {
    if (!popup.open && popup.button.current) setPlace(placeUnder(popup.button.current));
    popup.setOpen(!popup.open);
  };
  const pick = (next: T) => {
    popup.close();
    if (next !== value && popup.button.current) onPick(next, popup.button.current);
  };
  return (
    <span className="ac-pick">
      <button
        ref={popup.button}
        type="button"
        className={`btn ghost ac-drop${className ? ` ${className}` : ''}`}
        aria-haspopup="menu"
        aria-expanded={popup.open}
        aria-label={`${label}: ${current}`}
        onClick={toggle}
        onKeyDown={(event) => {
          if (event.key !== 'ArrowDown') return;
          event.preventDefault();
          if (!popup.open) toggle();
        }}
      >
        <span>{current}</span>
        <Icon name="down" />
      </button>
      {popup.open && (
        <div
          ref={popup.menu}
          className="ac-menu"
          role="menu"
          aria-label={label}
          tabIndex={-1}
          style={place}
          onKeyDown={popup.onKeyDown}
        >
          {options.map((option) => (
            <button
              key={option.value}
              type="button"
              role="menuitemradio"
              className="menu-item"
              aria-checked={option.value === value}
              disabled={option.off !== undefined}
              onClick={() => pick(option.value)}
            >
              <b>{option.name}</b>
              {(option.off ?? option.help) && <span className="dim">{option.off ?? option.help}</span>}
            </button>
          ))}
        </div>
      )}
    </span>
  );
}
