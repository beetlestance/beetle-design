/* A menu beside the left panel opens as the mouse rests on its row, with no press, and closes as the
   mouse leaves both the row and the card. Only a mouse that moved there opens one: a button that
   came under a resting pointer, as the bar's do when Play adds to it, would otherwise open a card
   unasked, and the next press on a live page would be lost to it. The keyboard's place does not move until a press or a key. */
import { useEffect, useRef, type Dispatch, type PointerEvent, type RefObject, type SetStateAction } from 'react';
import type { Start } from './MenuCard.js';

/** Long enough that crossing a row on the way elsewhere opens nothing. */
const REST_MS = 90;
/** Long enough to cross from the row to the card. */
const LEAVE_MS = 260;

type Open = Start | undefined;

/** While a card the mouse opened is there, Escape closes it wherever the keyboard is, before the page
    hears the key, and live pictures let the mouse through (menu.css): one that takes it would not
    say that it left the card. */
function useWhileOpen(open: Open, setOpen: Dispatch<SetStateAction<Open>>) {
  useEffect(() => {
    if (open !== 'hover') return;
    const root = document.documentElement;
    root.dataset['menuHover'] = '';
    const escape = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      event.preventDefault();
      event.stopPropagation();
      setOpen(undefined);
    };
    document.addEventListener('keydown', escape, true);
    return () => {
      delete root.dataset['menuHover'];
      document.removeEventListener('keydown', escape, true);
    };
  }, [open, setOpen]);
}

interface Hovered {
  /** Whether this menu opens so at all. */
  on: boolean;
  open: Open;
  setOpen: Dispatch<SetStateAction<Open>>;
  button: RefObject<HTMLButtonElement | null>;
  card: RefObject<HTMLDivElement | null>;
}

export function useHoverOpen({ on, open, setOpen, button, card }: Hovered) {
  const timer = useRef<number>(undefined);
  const stop = () => window.clearTimeout(timer.current);
  /** One opening for each visit of the button: none after a press, or a close. */
  const spent = useRef(false);
  const press = () => {
    stop();
    spent.current = true;
  };
  useEffect(() => stop, []);
  useWhileOpen(open, setOpen);
  if (!on) return { press, row: {}, card: {} };
  const close = () => {
    stop();
    if (open !== undefined && open !== 'hover') return;
    timer.current = window.setTimeout(() => {
      if (card.current?.contains(document.activeElement)) button.current?.focus();
      setOpen((now) => (now === 'hover' ? undefined : now));
    }, LEAVE_MS);
  };
  const rest = (event: PointerEvent) => {
    if (event.pointerType !== 'mouse' || event.buttons !== 0 || spent.current) return;
    stop();
    timer.current = window.setTimeout(() => {
      spent.current = true;
      setOpen((now) => now ?? 'hover');
    }, REST_MS);
  };
  const leave = () => {
    spent.current = false;
    close();
  };
  return {
    press,
    // Still on the button after coming back from the card: it stays.
    row: { onPointerEnter: stop, onPointerMove: rest, onPointerLeave: leave },
    card: { onPointerEnter: stop, onPointerLeave: close },
  };
}
