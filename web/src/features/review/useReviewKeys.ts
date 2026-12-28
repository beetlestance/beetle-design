import { useContext, useEffect, useRef } from 'react';
import { Leaving } from '../../components/Held.js';
import { useSnap } from '../../components/motion.js';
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
  // A view on its way out (components/Held.tsx) takes none.
  const leaving = useContext(Leaving);
  const current = useRef(keys);
  const off = useRef(leaving);
  const snap = useRef(useSnap());
  useEffect(() => {
    current.current = keys;
    off.current = leaving;
  });
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (off.current) return;
      const name = pressedKeys(event).find((n) => current.current[n] !== undefined);
      if (name === undefined) return;
      event.preventDefault();
      snap.current();
      // Held down, Approve would go on through states nobody looked at.
      if (!(event.repeat && name === 'a')) current.current[name]?.();
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, []);
}
