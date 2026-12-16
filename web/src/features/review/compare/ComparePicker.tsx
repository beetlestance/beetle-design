/* Compare with, in the path after the revision (comparison plan, step 1): closed it is a
   history icon with a hover label, or reads "vs <label>" while comparing; open, a menu of the earlier revisions with their arrival
   dates, newest first, then Stop comparing. With one revision it is disabled with the reason.
   A menu button: Enter, Space or ↓ open it on the first item, ↑ ↓ Home End move, Escape closes
   it back on the button. */
import { useEffect, useId, useRef, useState, type KeyboardEvent } from 'react';
import { tip } from '../../../components/HoverLabel.js';
import { Icon } from '../../../components/Icon.js';
import type { ReviewModel } from '../model.js';
import { shortId } from '../useRevisionLabel.js';
import { notHere, useComparison, useEarlier } from './data.js';
import { isRevisionId, useCompareLink } from './link.js';

const when = new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' });

const items = (menu: HTMLElement | null) => [
  ...(menu?.querySelectorAll<HTMLButtonElement>('[role^="menuitem"]') ?? []),
];

const MOVES: Record<string, (at: number, n: number) => number> = {
  ArrowDown: (at, n) => (at + 1) % n,
  ArrowUp: (at, n) => (at - 1 + n) % n,
  Home: () => 0,
  End: (_at, n) => n - 1,
};

function usePopup() {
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

function useBeforeLabel(project: string, model: ReviewModel) {
  const link = useCompareLink();
  const earlier = useEarlier(project, model.revision.id);
  const compared = useComparison(project, link.before, model.revision.id);
  const before = link.before;
  const listed = earlier.list.revisions.find((r) => r.id === before)?.label;
  const label = compared.data?.before.label ?? listed ?? (before ? shortId(before) : undefined);
  const bad = before !== undefined && (!isRevisionId(before) || notHere(compared.error));
  return { link, earlier, label, bad };
}

/** Why the picker is off, or '' when there is something to compare with. */
function offReason(earlier: ReturnType<typeof useEarlier>): string {
  const { total, query } = earlier.list;
  if (total === 1) return 'Only revision: push another bundle to compare';
  if (earlier.found && earlier.earlier.length === 0 && !query.hasNextPage) return 'No earlier revision to compare with';
  return '';
}

/** The button's text, accessible name and hover label. */
function wording(before: string | undefined, label: string | undefined, off: string) {
  if (off) return { text: off.split(':')[0], name: off, title: off };
  if (!before)
    return {
      text: undefined,
      name: 'Compare with an earlier revision',
      title: 'Compare with an earlier revision',
    };
  return {
    text: undefined,
    name: `vs ${label ?? before}: comparing, change or stop`,
    title: 'Compare with: change or stop comparing',
  };
}

export function ComparePicker({ model, project }: { model: ReviewModel; project: string }) {
  const { link, earlier, label, bad } = useBeforeLabel(project, model);
  const popup = usePopup();
  const menuId = useId();
  const off = link.before ? '' : offReason(earlier);
  const words = wording(link.before, label, off);
  return (
    <span className="cmp-picker">
      <button
        ref={popup.button}
        type="button"
        className={['cmp-pick', link.before && 'is-on', bad && 'is-bad', !link.before && !off && 'is-icon']
          .filter(Boolean)
          .join(' ')}
        aria-haspopup="menu"
        aria-expanded={popup.open}
        aria-controls={popup.open ? menuId : undefined}
        aria-label={words.name}
        {...tip(words.title)}
        disabled={off !== ''}
        onClick={() => popup.setOpen(!popup.open)}
        onKeyDown={(event) => {
          if (event.key !== 'ArrowDown') return;
          event.preventDefault();
          popup.setOpen(true);
        }}
      >
        <ButtonFace bad={bad} text={words.text} label={label} off={off !== ''} comparing={link.before !== undefined} />
      </button>
      {popup.open && (
        <Menu
          id={menuId}
          model={model}
          earlier={earlier}
          before={link.before}
          popup={popup}
          onPick={(id) => link.setBefore(id, model.revision.id)}
        />
      )}
    </span>
  );
}

/** Off: the history icon alone, as in the design reference. Comparing: "vs <label>" and a chevron. */
function ButtonFace(props: {
  bad: boolean;
  text: string | undefined;
  label: string | undefined;
  off: boolean;
  comparing: boolean;
}) {
  if (!props.comparing && !props.off) return <Icon name="history" />;
  return (
    <>
      {props.bad && <span className="cmp-dot is-bad" aria-hidden="true" />}
      {props.text ?? (
        <>
          <span className="cmp-vs">vs</span> <span className="cmp-vs-label">{props.label}</span>
        </>
      )}
      {!props.off && <Icon name="down" />}
    </>
  );
}

interface MenuProps {
  id: string;
  model: ReviewModel;
  earlier: ReturnType<typeof useEarlier>;
  before: string | undefined;
  popup: ReturnType<typeof usePopup>;
  onPick: (id: string | undefined) => void;
}

function Menu({ id, model, earlier, before, popup, onPick }: MenuProps) {
  const { query } = earlier.list;
  const pick = (to: string | undefined) => () => {
    onPick(to);
    popup.close();
  };
  return (
    <div
      id={id}
      ref={popup.menu}
      className="cmp-menu"
      role="menu"
      tabIndex={-1}
      aria-label="Compare with"
      onKeyDown={popup.onKeyDown}
    >
      <p className="cmp-menu-head" aria-hidden="true">
        Compare {model.revision.label} with
      </p>
      {earlier.earlier.map((r, i) => (
        <button key={r.id} type="button" role="menuitemradio" aria-checked={r.id === before} onClick={pick(r.id)}>
          <span className="cmp-menu-id">{r.label}</span>
          <span className="dim">{when.format(new Date(r.createdAt))}</span>
          {i === 0 && <span className="dim">previous</span>}
        </button>
      ))}
      {query.isPending && <p className="cmp-menu-note">Loading revisions</p>}
      {query.isError && <p className="cmp-menu-note">The revisions could not be loaded.</p>}
      {(query.isError || query.hasNextPage) && (
        <button
          type="button"
          role="menuitem"
          disabled={query.isFetching}
          onClick={() => void (query.isError ? query.refetch() : query.fetchNextPage())}
        >
          {query.isError ? 'Retry' : 'More revisions'}
        </button>
      )}
      {before && (
        <>
          <span className="cmp-menu-sep" role="separator" />
          <button type="button" role="menuitem" onClick={pick(undefined)}>
            Stop comparing
          </button>
        </>
      )}
    </div>
  );
}
