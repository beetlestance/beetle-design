import { useEffect, useRef } from 'react';

/** Review's single-key shortcuts (the viewer plan's key list). Keys typed into a field, or with
    a modifier, are left alone. */
export type KeyMap = Partial<Record<string, () => void>>;

const ALIASES: Record<string, string> = { ArrowRight: 'j', ArrowLeft: 'k' };

function ignored(event: KeyboardEvent): boolean {
  if (event.metaKey || event.ctrlKey || event.altKey || event.defaultPrevented) return true;
  const target = event.target as HTMLElement | null;
  return target?.closest('input, textarea, select, [contenteditable="true"]') != null;
}

export function useReviewKeys(keys: KeyMap): void {
  const current = useRef(keys);
  useEffect(() => {
    current.current = keys;
  });
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (ignored(event)) return;
      const action = current.current[ALIASES[event.key] ?? event.key];
      if (!action) return;
      event.preventDefault();
      action();
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, []);
}
