/* The side panel's Screens list while Play is on with no flow: every screen with the interactions
   that stay inside it, leave it and arrive at it, and the way through them. Pure. */
import { filtered, searched, type Choice, type TreeScreen, type TreeState } from '../../components/screenRows.js';
import type { Steps } from '../../components/StateSteps.js';
import type { Item } from './interactionItems.js';
import { titleOf, type Design } from './model.js';
import { factsOf, shownAs } from './shownAs.js';
import type { Picked } from './useInteractionPlay.js';

const statusOf = ({ approved, open, fixed }: Item) =>
  approved ? 'approved' : open > 0 ? 'changes' : fixed ? 'fixed' : 'undecided';

/** An interaction's mark and words; "tried" once it was played, unless it is approved. A variant is
    not approved, so there it says only what its comments do. */
export function shownOf(item: Item, tried: boolean, variant = false) {
  const status = statusOf(item);
  const facts = factsOf(
    { status, open: item.open, fixed: item.fixed },
    { differs: item.changed, lapsed: false, how: undefined },
  );
  const shown = shownAs(status, facts, tried && !item.approved ? 'tried' : undefined);
  if (!variant) return shown;
  const mark = shown.mark === 'undecided' ? ('none' as const) : shown.mark;
  return { ...shown, mark, facts: shown.facts.filter((fact) => fact !== 'undecided') };
}

export interface RowsAsked {
  design: Design;
  /** The design is a variant's. */
  variant: boolean;
  items: readonly Item[];
  picked: Picked | undefined;
  tried: ReadonlySet<string>;
  /** The screen on view. */
  here: string;
  onRow: (item: Item, side: Picked['side']) => void;
  onScreen: (screen: string) => void;
}

type Kind = 'Inside' | 'Exits' | 'Enters';
type Entry = [Kind, Item];

/** By screen, what stands under it, in the order of the kinds. */
function byScreen(items: readonly Item[]) {
  const out = new Map<string, Entry[]>();
  const add = (screen: string, entry: Entry) => {
    const known = out.get(screen);
    if (known) known.push(entry);
    else out.set(screen, [entry]);
  };
  for (const item of items) if (item.to === item.screen) add(item.screen, ['Inside', item]);
  for (const item of items) if (item.to !== item.screen) add(item.screen, ['Exits', item]);
  for (const item of items) if (item.to !== item.screen && item.to !== 'back') add(item.to, ['Enters', item]);
  return out;
}

function titled([kind, item]: Entry, titles: ReadonlyMap<string, string>) {
  if (kind === 'Inside') return titleOf(item.press);
  if (kind === 'Enters') return `From ${titles.get(item.screen) ?? titleOf(item.screen)}`;
  return item.to === 'back' ? 'Back' : `To ${titles.get(item.to) ?? titleOf(item.to)}`;
}

/** The rows of one screen; two that would read the same also say their press. */
function rowsOf(entries: Entry[], titles: ReadonlyMap<string, string>, asked: RowsAsked): TreeState[] {
  const named = entries.map((entry) => [entry, titled(entry, titles)] as const);
  const times = new Map<string, number>();
  for (const [[kind], title] of named) times.set(`${kind} ${title}`, (times.get(`${kind} ${title}`) ?? 0) + 1);
  return named.map(([[kind, item], title]) => {
    const side = kind === 'Enters' ? 'in' : 'out';
    const shown = shownOf(item, asked.tried.has(item.name), asked.variant);
    const by = (times.get(`${kind} ${title}`) ?? 0) > 1 && kind !== 'Inside' ? titleOf(item.press) : undefined;
    return {
      key: `${side}:${item.name}`,
      as: item.name,
      group: kind,
      title,
      current: asked.picked?.name === item.name && asked.picked.side === side,
      ...shown,
      count: item.open,
      // The press's name is cut before the title; the row's label has both.
      ...(by !== undefined && { by, hint: `${title} · ${by}` }),
      onPick: () => asked.onRow(item, side),
    };
  });
}

/** The screen whose fold the picked row is in. */
function branchOf({ picked, here }: RowsAsked) {
  if (!picked) return here;
  const [screen = here, , to = here] = picked.name.split('.');
  return picked.side === 'in' ? to : screen;
}

export function interactionRows(asked: RowsAsked): TreeScreen[] {
  const titles = new Map(asked.design.screens.map((s) => [s.id, s.title]));
  const under = byScreen(asked.items);
  const open = branchOf(asked);
  // While the list is still read every screen stands; then only those that have one.
  const listed = asked.items.length > 0 ? asked.design.screens.filter((s) => under.has(s.id)) : asked.design.screens;
  return listed.map((screen) => {
    const entries = under.get(screen.id) ?? [];
    return {
      id: screen.id,
      title: screen.title,
      group: screen.group,
      bare: true,
      open: screen.id === open,
      count: entries.reduce((n, [, item]) => n + item.open, 0),
      onPick: () => asked.onScreen(screen.id),
      states: rowsOf(entries, titles, asked),
    };
  });
}

interface Walked {
  picked: string | undefined;
  choice: Choice;
  query: string;
}

/** Previous and next through the listed interactions, each once. */
export function interactionSteps(screens: TreeScreen[], { picked, choice, query }: Walked): Steps {
  const once = new Map<string, TreeState>();
  for (const row of searched(filtered(screens, choice), query).flatMap((s) => s.states))
    if (row.as !== undefined && !once.has(row.as)) once.set(row.as, row);
  const rows = [...once.values()];
  const at = picked === undefined ? -1 : rows.findIndex((r) => r.as === picked);
  const next = rows[at + 1] ?? rows[0];
  const previous = rows[at - 1] ?? rows.at(-1);
  return {
    noun: 'interaction',
    at,
    total: rows.length,
    narrowed: choice !== 'all' || query.trim() !== '',
    previous: previous?.title,
    next: next?.title,
    onStep: (by) => (by > 0 ? next : previous)?.onPick(),
  };
}
