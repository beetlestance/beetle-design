/* The app's one menu: a button and its card (MenuCard), placed by menuPlace and styled by
   styles/menu.css. Every menu is this part; a screen says only what its rows are.
   Enter, Space or ↓ open it on the chosen or first row, ↑ on the last; a press elsewhere closes.
   One beside the panel, or one that says so, opens as the mouse rests on it (hoverOpen). */
import { useEffect, useId, useRef, useState, type ButtonHTMLAttributes, type ReactNode } from 'react';
import { tip } from './HoverLabel.js';
import { useHoverOpen } from './hoverOpen.js';
import { MenuCard, type Start } from './MenuCard.js';
import type { MenuEntry } from './MenuRows.js';
import { placeCard, type Place } from './menuPlace.js';

export type { MenuEntry, MenuRow } from './MenuRows.js';

/** Closes the menu that is open: one menu in the whole app. */
let closeOpen: (() => void) | undefined;

export interface MenuSpec {
  /** The grey heading: what the menu lists. */
  heading: string;
  /** The menu's accessible name, where it is not the heading. */
  label?: string | undefined;
  entries: MenuEntry[];
  /** Above the rows. */
  top?: ReactNode;
  /** Below its button (the top bar, a caption), above it (the bottom bar) or beside the panel. */
  place?: Place | undefined;
  /** Opens as the mouse rests on its button, as those beside the panel do. */
  rests?: boolean | undefined;
}

interface Props extends ButtonHTMLAttributes<HTMLButtonElement> {
  menu: MenuSpec;
  /** The button's hover label, while the menu is closed. */
  hover?: string | undefined;
}

export function MenuButton({ menu, hover, children, ...rest }: Props) {
  const [open, setOpen] = useState<Start>();
  const button = useRef<HTMLButtonElement>(null);
  const card = useRef<HTMLDivElement>(null);
  const id = useId();
  const hovered = useHoverOpen({
    on: (menu.place === 'side' || menu.rests === true) && !rest.disabled,
    open,
    setOpen,
    button,
    card,
  });
  const close = (refocus: boolean) => {
    if (refocus) button.current?.focus();
    setOpen(undefined);
  };
  useEffect(() => {
    if (!open) return;
    closeOpen?.();
    const mine = () => setOpen(undefined);
    closeOpen = mine;
    const away = (event: PointerEvent) => {
      const target = event.target as Node;
      if (!card.current?.contains(target) && !button.current?.contains(target)) setOpen(undefined);
    };
    document.addEventListener('pointerdown', away);
    return () => {
      document.removeEventListener('pointerdown', away);
      if (closeOpen === mine) closeOpen = undefined;
    };
  }, [open]);
  const shown = open !== undefined && !rest.disabled;
  return (
    <>
      <button
        {...rest}
        ref={button}
        type="button"
        aria-haspopup="menu"
        aria-expanded={shown}
        aria-controls={shown ? id : undefined}
        {...(!shown && hover ? tip(hover) : {})}
        {...hovered.row}
        onClick={() => {
          hovered.press();
          setOpen(open && open !== 'hover' ? undefined : 'first');
        }}
        onKeyDown={(event) => {
          if (event.key !== 'ArrowDown' && event.key !== 'ArrowUp') return;
          event.preventDefault();
          event.stopPropagation();
          setOpen(event.key === 'ArrowUp' ? 'last' : 'first');
        }}
      >
        {children}
      </button>
      {shown && (
        <MenuCard
          id={id}
          cardRef={card}
          heading={menu.heading}
          label={menu.label}
          entries={menu.entries}
          top={menu.top}
          start={open}
          opener={button}
          pointer={hovered.card}
          onClose={close}
          place={() => {
            if (card.current && button.current) placeCard(card.current, button.current, menu.place ?? 'below');
          }}
        />
      )}
    </>
  );
}
