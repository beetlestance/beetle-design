/* A menu button's popup: Enter, Space or ↓ open it on the first item, ↑ ↓ Home End move, Escape
   closes it back on the button, Tab or a press elsewhere closes it. */
import { useEffect, useRef, useState, type KeyboardEvent } from 'react';

const items = (menu: HTMLElement | null) => [
  ...(menu?.querySelectorAll<HTMLButtonElement>('[role^="menuitem"]:not(:disabled)') ?? []),
];

const MOVES: Record<string, (at: number, n: number) => number> = {
  ArrowDown: (at, n) => (at + 1) % n,
  ArrowUp: (at, n) => (at - 1 + n) % n,
  Home: () => 0,
  End: (_at, n) => n - 1,
};

export function usePopup() {
  const [open, setOpen] = useState(false);
  const button = useRef<HTMLButtonElement>(null);
  const menu = useRef<HTMLDivElement>(null);
  const close = (refocus = true) => {
    setOpen(false);
    if (refocus) button.current?.focus();
  };
  useEffect(() => {
    if (!open) return;
    items(menu.current)[0]?.focus();
    const away = (event: PointerEvent) => {
      const target = event.target as Node;
      if (!menu.current?.contains(target) && !button.current?.contains(target)) setOpen(false);
    };
    document.addEventListener('pointerdown', away);
    return () => document.removeEventListener('pointerdown', away);
  }, [open]);
  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.key === 'Tab') return close(false);
    if (event.key === ' ' || event.key === 'Enter') return;
    const list = items(menu.current);
    const move = MOVES[event.key];
    if (event.key === 'Escape') close();
    else if (move && list.length)
      list[move(list.indexOf(document.activeElement as HTMLButtonElement), list.length)]?.focus();
    else if (event.key.length !== 1) return;
    // Handled here: the screen's single-key shortcuts stay out of an open menu.
    event.preventDefault();
    event.stopPropagation();
  };
  return { open, setOpen, button, menu, close, onKeyDown };
}
