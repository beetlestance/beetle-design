/* The card of a menu. It is drawn in the browser's top layer, so no panel, bar or dialog cuts it
   off, while it stays in the page where its button is. Keys: ↑ ↓ Home End and a letter move;
   Escape and Tab close. */
import {
  useEffect,
  useLayoutEffect,
  useRef,
  type HTMLAttributes,
  type KeyboardEvent,
  type ReactNode,
  type RefObject,
} from 'react';
import { useComeAndGo } from './motion.js';
import { isRow, Row, type MenuEntry, type MenuRow } from './MenuRows.js';

/** Which row takes focus as a card opens: the chosen one or the first, the last, or none. A card the
    mouse opened by resting on its row (hoverOpen) takes none either. */
export type Start = 'first' | 'last' | 'none' | 'hover';

const rowsOf = (card: HTMLElement | null) =>
  [...(card?.querySelectorAll<HTMLElement>(':scope > [role^="menuitem"]') ?? [])].filter(
    (row) => row.getClientRects().length > 0,
  );

function focusStart(card: HTMLElement | null, start: Start) {
  if (start === 'none' || start === 'hover') return;
  const rows = rowsOf(card);
  const chosen = rows.find((row) => row.getAttribute('aria-checked') === 'true' && row.role === 'menuitemradio');
  (start === 'last' ? rows.at(-1) : (chosen ?? rows[0]))?.focus();
}

const MOVES: Record<string, (at: number, n: number) => number> = {
  ArrowDown: (at, n) => (at + 1) % n,
  ArrowUp: (at, n) => (at - 1 + n) % n,
  Home: () => 0,
  End: (_at, n) => n - 1,
};

/** The row the key moves to: by an arrow, Home or End, or the next one starting with the letter. */
function movedTo(rows: HTMLElement[], key: string): HTMLElement | undefined {
  const at = rows.indexOf(document.activeElement as HTMLElement);
  const move = MOVES[key];
  if (move) return rows[move(at, rows.length)];
  if (key.length !== 1 || key === ' ') return undefined;
  const after = [...rows.slice(at + 1), ...rows.slice(0, at + 1)];
  return after.find((row) => row.querySelector('.menu-name')?.textContent?.toLowerCase().startsWith(key.toLowerCase()));
}

/** Places the card now and whenever the window or a scroll moves what it stands by. */
function useCard(ref: RefObject<HTMLDivElement | null>, place: () => void, start: Start) {
  useLayoutEffect(() => {
    const card = ref.current;
    if (!card) return;
    if (!card.matches(':popover-open')) card.showPopover();
    place();
    // A row that was focused may be gone (a list that loaded more).
    if (document.activeElement === document.body) focusStart(card, start);
  });
  useLayoutEffect(() => focusStart(ref.current, start), [ref, start]);
  const latest = useRef(place);
  latest.current = place;
  useEffect(() => {
    const again = (event: Event) => {
      if (!(event.target instanceof Node && ref.current?.contains(event.target))) latest.current();
    };
    window.addEventListener('scroll', again, true);
    window.addEventListener('resize', again);
    return () => {
      window.removeEventListener('scroll', again, true);
      window.removeEventListener('resize', again);
    };
  }, [ref]);
}

export interface CardProps {
  id?: string | undefined;
  /** The grey heading: what the menu lists. */
  heading: string;
  /** The menu's accessible name, where it is not the heading. */
  label?: string | undefined;
  entries: MenuEntry[];
  /** Above the rows: who is signed in. */
  top?: ReactNode;
  start: Start;
  place: () => void;
  cardRef?: RefObject<HTMLDivElement | null> | undefined;
  opener: RefObject<HTMLButtonElement | null>;
  /** Told as the mouse comes and goes, for a card that closes by itself. */
  pointer?: Pick<HTMLAttributes<HTMLDivElement>, 'onPointerEnter' | 'onPointerLeave'> | undefined;
  /** Closes the menu, with `refocus` back on its button. */
  onClose: (refocus: boolean) => void;
}

/** Space presses a link too; a button does it by itself. */
function pressLink(event: KeyboardEvent) {
  if (event.key !== ' ' || !(document.activeElement instanceof HTMLAnchorElement)) return;
  event.preventDefault();
  document.activeElement.click();
}

/** What a key does; false where it is not one of the menu's. */
function act(key: string, onClose: CardProps['onClose'], card: HTMLElement | null): boolean {
  if (key === 'Escape') {
    onClose(true);
    return true;
  }
  const to = movedTo(rowsOf(card), key);
  to?.focus();
  return to !== undefined || key.length === 1;
}

/** Keys that stay in the menu, away from the screen's single-key shortcuts and a dialog's Escape. */
function useKeys(onClose: CardProps['onClose'], card: RefObject<HTMLDivElement | null>) {
  return (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.key === 'Tab') return onClose(true);
    if (event.ctrlKey || event.metaKey || event.altKey) return;
    event.stopPropagation();
    if (event.key === 'Enter' || event.key === ' ') return pressLink(event);
    if (act(event.key, onClose, card.current)) event.preventDefault();
  };
}

export function MenuCard(props: CardProps) {
  const { heading, entries, opener, onClose } = props;
  const own = useRef<HTMLDivElement>(null);
  const card = props.cardRef ?? own;
  useCard(card, props.place, props.start);
  useComeAndGo(card, 'menu');
  const onKeyDown = useKeys(onClose, card);
  const icons = entries.filter(isRow).some((e) => e.icon !== undefined);
  const pick = (row: MenuRow, element: HTMLElement) => {
    if (row.off !== undefined) return;
    if (!row.stays) onClose(row.to === undefined);
    else element.focus();
    if (opener.current) row.onPick?.(opener.current);
  };
  return (
    <div
      id={props.id}
      ref={card}
      popover="manual"
      className="menu"
      role="menu"
      tabIndex={-1}
      aria-label={props.label ?? heading}
      onKeyDown={onKeyDown}
      {...props.pointer}
    >
      {props.top}
      {heading && (
        <div className="menu-head" aria-hidden="true">
          {heading}
        </div>
      )}
      {entries.map((entry, at) =>
        entry === 'line' ? (
          <div key={`line-${at}`} className="menu-line" role="separator" />
        ) : 'head' in entry ? (
          <div key={entry.head} className="menu-head" role="separator" aria-label={entry.head}>
            {entry.head}
          </div>
        ) : (
          <Row key={entry.id} row={entry} icons={icons} onPick={(element) => pick(entry, element)} />
        ),
      )}
    </div>
  );
}
