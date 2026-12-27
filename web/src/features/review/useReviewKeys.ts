import { useEffect, useRef } from 'react';
import { shortcutSettings, shortcutsPaused } from '../../components/settings.js';
import { resolvePress } from '../../components/shortcuts.js';

/** Review's single-key shortcuts (the viewer plan's key list), by their default names. The
    reviewer's settings (`components/shortcuts.ts`) say which key now does each, or none. */
export type KeyMap = Partial<Record<string, () => void>>;

/** A field being typed into, or anything in a modal dialog, which owns the keyboard. */
const typing = (target: EventTarget | null) =>
  target instanceof Element &&
  target.closest('input, textarea, select, [contenteditable="true"], [aria-modal="true"]') != null;

/** What a key press asks for, by default key names, most likely first. Nothing while the press
    is typed into a field, was handled already, or the Keyboard shortcuts dialog is open. */
export function pressedKeys(event: KeyboardEvent): string[] {
  if (event.defaultPrevented || shortcutsPaused() || typing(event.target)) return [];
  return resolvePress(event, shortcutSettings());
}

export function useReviewKeys(keys: KeyMap): void {
  const current = useRef(keys);
  useEffect(() => {
    current.current = keys;
  });
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      const name = pressedKeys(event).find((n) => current.current[n] !== undefined);
      if (name === undefined) return;
      event.preventDefault();
      // Held down, Approve would go on through states nobody looked at.
      if (!(event.repeat && name === 'a')) current.current[name]?.();
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, []);
}
