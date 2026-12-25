/* A narrow window's bottom sheet: opening it moves focus in, Escape closes it, and closing gives
   focus back to the button that opened it. */
import { useEffect, useRef } from 'react';

export function useSheet(open: boolean, onClose: () => void) {
  const sheet = useRef<HTMLElement>(null);
  const close = useRef(onClose);
  useEffect(() => {
    close.current = onClose;
  });
  useEffect(() => {
    const el = sheet.current;
    if (!open || !el) return undefined;
    const opener = document.activeElement;
    (el.querySelector<HTMLElement>('.st-close') ?? el.querySelector<HTMLElement>('button, a[href]'))?.focus();
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      event.preventDefault();
      close.current();
    };
    el.addEventListener('keydown', onKey);
    return () => {
      el.removeEventListener('keydown', onKey);
      if (opener instanceof HTMLElement) opener.focus();
    };
  }, [open]);
  return sheet;
}
