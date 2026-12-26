/* The card of a menu and, beside one of its rows, a second card of the same kind. It is drawn in
   the browser's top layer, so no panel, bar or dialog cuts it off, while it stays in the page where
   its button is. Keys: ↑ ↓ Home End and a letter move; → opens a second card; ← and Escape go back
   from one; Escape and Tab close. */
import {
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type KeyboardEvent,
  type ReactNode,
  type RefObject,
} from 'react';
import { isRow, Row, type MenuEntry, type MenuRow } from './MenuRows.js';
import { placeSecond } from './menuPlace.js';
import { Icon } from './Icon.js';

/** Which row takes focus as a card opens: the chosen one or the first, the last, or none. */
export type Start = 'first' | 'last' | 'none';

/** A second card closes this long after the pointer rests on another row. */
const LINGER = 200;

const rowsOf = (card: HTMLElement | null) =>
  [...(card?.querySelectorAll<HTMLElement>(':scope > [role^="menuitem"]') ?? [])].filter(
    (row) => row.getClientRects().length > 0,
  );

function focusStart(card: HTMLElement | null, start: Start) {
  if (start === 'none') return;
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

/** The second card that is open, by its row. */
function useSecond(card: RefObject<HTMLDivElement | null>) {
  const [second, setSecond] = useState<{ id: string; start: Start }>();
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const keep = () => clearTimeout(timer.current);
  useEffect(() => keep, []);
  const rowOf = (id: string) => rowsOf(card.current).find((row) => row.dataset.row === id);
  const open = (id: string, start: Start) => {
    keep();
    setSecond((now) => (now?.id === id && start === 'none' ? now : { id, start }));
  };
  const hover = (row: MenuRow) => {
    keep();
    if (row.menu && row.off === undefined) open(row.id, 'none');
    else timer.current = setTimeout(() => setSecond(undefined), LINGER);
  };
  const back = () => {
    if (second) rowOf(second.id)?.focus();
    setSecond(undefined);
  };
  return { second, open, hover, back, keep, rowOf };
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
  /** Closes the whole menu, with `refocus` back on its button. */
  onClose: (refocus: boolean) => void;
  /** Set on a second card. */
  onBack?: (() => void) | undefined;
  onPointerEnter?: (() => void) | undefined;
}

type Nested = ReturnType<typeof useSecond>;

/** → opens the focused row's second card. */
function openSecond(entries: MenuEntry[], nested: Nested) {
  const id = (document.activeElement as HTMLElement | null)?.dataset.row;
  const row = entries.filter(isRow).find((e) => e.id === id);
  if (row?.menu && row.off === undefined) nested.open(row.id, 'first');
}

/** Space presses a link too; a button does it by itself. */
function pressLink(event: KeyboardEvent) {
  if (event.key !== ' ' || !(document.activeElement instanceof HTMLAnchorElement)) return;
  event.preventDefault();
  document.activeElement.click();
}

/** What a key does; false where it is not one of the menu's. */
function act(key: string, props: CardProps, card: HTMLElement | null, nested: Nested): boolean {
  if (key === 'Escape') (props.onBack ?? (() => props.onClose(true)))();
  else if (key === 'ArrowLeft') props.onBack?.();
  else if (key === 'ArrowRight') openSecond(props.entries, nested);
  else {
    const to = movedTo(rowsOf(card), key);
    to?.focus();
    return to !== undefined || key.length === 1;
  }
  return true;
}

/** Keys that stay in the menu, away from the screen's single-key shortcuts and a dialog's Escape. */
function useKeys(props: CardProps, card: RefObject<HTMLDivElement | null>, nested: Nested) {
  return (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.key === 'Tab') return props.onClose(true);
    if (event.ctrlKey || event.metaKey || event.altKey) return;
    event.stopPropagation();
    if (event.key === 'Enter' || event.key === ' ') return pressLink(event);
    if (act(event.key, props, card.current, nested)) event.preventDefault();
  };
}

export function MenuCard(props: CardProps) {
  const { heading, entries, opener, onClose } = props;
  const own = useRef<HTMLDivElement>(null);
  const card = props.cardRef ?? own;
  const nested = useSecond(card);
  useCard(card, props.place, props.start);
  const onKeyDown = useKeys(props, card, nested);
  const icons = entries.filter(isRow).some((e) => e.icon !== undefined);
  const pick = (row: MenuRow, element: HTMLElement) => {
    if (row.off !== undefined) return;
    if (row.menu) return nested.open(row.id, 'first');
    if (!row.stays) onClose(row.to === undefined);
    else element.focus();
    if (opener.current) row.onPick?.(opener.current);
  };
  const opened = entries.filter(isRow).find((e) => e.id === nested.second?.id);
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
      onPointerEnter={props.onPointerEnter}
    >
      {props.onBack && (
        <button type="button" role="menuitem" tabIndex={-1} className="menu-row menu-back" onClick={props.onBack}>
          <Icon name="prev" />
          <span className="menu-name">Back</span>
        </button>
      )}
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
          <Row
            key={entry.id}
            row={entry}
            icons={icons}
            open={entry.id === opened?.id}
            onPick={(element) => pick(entry, element)}
            onHover={() => nested.hover(entry)}
          />
        ),
      )}
      {opened?.menu && nested.second && (
        <MenuCard
          key={opened.id}
          heading={opened.menu.heading}
          entries={opened.menu.entries}
          start={nested.second.start}
          opener={opener}
          onClose={onClose}
          onBack={nested.back}
          onPointerEnter={nested.keep}
          place={() => {
            const [second, row] = [card.current?.querySelector<HTMLElement>(':scope > .menu'), nested.rowOf(opened.id)];
            if (second && card.current && row) placeSecond(second, card.current, row);
          }}
        />
      )}
    </div>
  );
}
