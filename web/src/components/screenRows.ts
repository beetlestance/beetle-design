/* What the side panel's list is made of, and its filter: what holds of each state, the counts, what a
   choice leaves, and previous and next through it. Pure. */
import type { Steps } from './StateSteps.js';

export type TreeMark = 'approved' | 'changes' | 'fixed' | 'changed' | 'undecided' | 'fail' | 'none';

export const MARK_WORDS: Record<TreeMark, string> = {
  approved: 'Approved',
  changes: 'Changes requested',
  fixed: 'Fixed, check it',
  changed: 'Changed',
  undecided: 'Not decided',
  fail: 'Does not load',
  none: '',
};

/** What can hold of a state, and be filtered by; several may. A row says one, the first in this
    order. */
export type Reason = 'comment' | 'fixed' | 'changed' | 'again' | 'hidden' | 'undecided';
export type Choice = 'all' | Reason;

export const CHOICE_NAMES: Record<Choice, string> = {
  all: 'All',
  comment: 'Open comments',
  fixed: 'Fixed, check it',
  changed: 'Changed',
  again: 'Approve again',
  hidden: 'Hidden changes',
  undecided: 'Not decided',
};

/** How a row says its reason: its mark, and a word where the mark and count do not say it. */
export const REASON_SHOWN: Record<Reason, { mark: TreeMark; word?: string }> = {
  comment: { mark: 'changes' },
  fixed: { mark: 'fixed', word: 'fixed' },
  changed: { mark: 'changed', word: 'changed' },
  again: { mark: 'undecided', word: 'approve again' },
  hidden: { mark: 'changed', word: 'changed, hidden' },
  undecided: { mark: 'undecided' },
};

/** Said on a screen's own row, and where a choice leaves nothing. */
const SCREEN_WORDS: Record<Reason, string> = {
  comment: 'open comment',
  fixed: 'fixed',
  changed: 'changed',
  again: 'approve again',
  hidden: 'changed, hidden',
  undecided: 'not decided',
};

export const NOTHING_SAID: Record<Reason, string> = {
  comment: 'No open comments.',
  fixed: 'Nothing to check.',
  changed: 'Nothing changed.',
  again: 'Nothing to approve again.',
  hidden: 'No hidden changes.',
  undecided: 'Nothing left to decide.',
};

export interface TreeState {
  key: string;
  title: string;
  current: boolean;
  mark?: TreeMark | undefined;
  /** Open comments. */
  count?: number | undefined;
  /** Said at the right, always whole, so a word or two: "fixed", "changed", "not in the design". */
  note?: string | undefined;
  /** Said after it, cut where there is no room: "by Menu and Nav", a variant's name. */
  by?: string | undefined;
  /** The mark is not said in words: the note and the count say all there is. */
  unsaid?: boolean | undefined;
  /** The row's hover label. */
  hint?: string | undefined;
  /** What it is listed under, besides All. */
  facts?: readonly Reason[] | undefined;
  /** It cannot be approved: it does not load. */
  blocked?: boolean | undefined;
  /** Could not be compared: listed under Changed, not counted. */
  unread?: boolean | undefined;
  /** For a part's row: the states only it changed. */
  states?: number | undefined;
  /** The fold of its screen it stands in: "Inside", "Exits". */
  group?: string | undefined;
  /** What the row stands for, where another row stands for it too: counted and approved once. */
  as?: string | undefined;
  onPick: () => void;
}

export interface TreeScreen {
  id: string;
  title: string;
  /** The named group it is listed in; neighbours of one group stand under its name. */
  group?: string | undefined;
  open: boolean;
  mark?: TreeMark | undefined;
  count?: number | undefined;
  note?: string | undefined;
  /** Said after the name, open or not: "3 variants". */
  tag?: string | undefined;
  /** A variant of it is picked: a tick after the tag. */
  picked?: boolean | undefined;
  /** Its note is said while the screen is open too. */
  noted?: boolean | undefined;
  /** What the screen is listed under by itself, where none of its states is. */
  own?: readonly Reason[] | undefined;
  /** With no rows it is not one to count: it only holds rows. */
  bare?: boolean | undefined;
  onPick: () => void;
  states: TreeState[];
}

/** What screens are held against for Changed; without it nothing is found changed. */
export interface Since {
  /** "v10". */
  label: string;
  /** What Changed says of itself, where it is not "Changed since" a version. */
  said?: string | undefined;
  /** Some screen is still being compared, so the count is not settled. */
  settling: boolean;
  /** How many states are still being compared, where that is known. */
  waiting?: number | undefined;
  /** How many of the states listed only may have changed: they are being checked. */
  may?: number | undefined;
  /** Some state could not be compared. */
  unread?: boolean;
}

/** The mark of several states as one row, a screen's or a flow's: approved only when every one is,
    else changes, then fixed, else undecided. */
export function rolledUp(marks: readonly (TreeMark | undefined)[]) {
  if (marks.includes('changes')) return 'changes';
  if (marks.includes('fixed')) return 'fixed';
  return marks.length > 0 && marks.every((m) => m === 'approved') ? 'approved' : 'undecided';
}

const holds = ({ facts }: TreeState, choice: Reason) => facts?.includes(choice) === true;

const belongs = (state: TreeState, choice: Reason) =>
  holds(state, choice) || (choice === 'changed' && state.unread === true);

/** The screens a choice leaves, each with only the states that belong. */
export function filtered(screens: TreeScreen[], choice: Choice): TreeScreen[] {
  if (choice === 'all') return screens;
  return screens.flatMap((screen): TreeScreen[] => {
    const states = screen.states.filter((s) => belongs(s, choice));
    if (states.length > 0) return [{ ...screen, open: true, states }];
    return screen.own?.includes(choice) ? [{ ...screen, states, noted: true, note: SCREEN_WORDS[choice] }] : [];
  });
}

/** Under Changed a part's row says at its end that it is approved, else how many states only it
    changed. */
export const statesSaid = <Row extends TreeState>(rows: Row[], choice: Choice): Row[] =>
  choice === 'changed' ? rows.map(changedSaid) : rows;

function changedSaid<Row extends TreeState>(row: Row): Row {
  if (row.mark === 'approved') return { ...row, note: 'approved' };
  return row.states ? { ...row, note: `${row.states} ${row.states === 1 ? 'state' : 'states'}` } : row;
}

/** What the search leaves: a state where its name and its screen's hold every word, and all of a
    screen whose own name does. */
export function searched(screens: TreeScreen[], query: string): TreeScreen[] {
  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  if (words.length === 0) return screens;
  const has = (text: string) => words.every((w) => text.toLowerCase().includes(w));
  return screens.flatMap((screen) => {
    if (has(screen.title)) return [{ ...screen, open: true }];
    const states = screen.states.filter((s) => has(`${screen.title} ${s.title}`));
    return states.length > 0 ? [{ ...screen, open: true, states }] : [];
  });
}

/** How many rows a choice counts: states, or a screen listed by itself; rows that stand for one
    thing are one. */
export function countOf(screens: TreeScreen[], choice: Choice): number {
  const seen = new Set<string>();
  const fresh = ({ as }: TreeState) => as === undefined || (!seen.has(as) && seen.add(as).size > 0);
  return filtered(screens, choice).reduce((n, screen) => {
    if (screen.states.length === 0) return n + (screen.bare ? 0 : 1);
    const counted = choice === 'all' ? screen.states : screen.states.filter((s) => holds(s, choice));
    return n + counted.filter(fresh).length;
  }, 0);
}

/** The choices that only a comparison fills. */
export const byComparing = (choice: Choice) => choice === 'changed' || choice === 'hidden';

/** The choice in force: without a comparison these say nothing, so all is shown. */
export const choiceIn = (screens: TreeScreen[], choice: Choice, since: Since | undefined): Choice =>
  byComparing(choice) && !since && countOf(screens, choice) === 0 ? 'all' : choice;

interface Entry {
  key: string;
  name: string;
  current: boolean;
  listed: boolean;
  onPick: () => void;
}

/** Every screen and state in order, with whether the choice and the search list it. */
function entriesOf(screens: TreeScreen[], choice: Choice, query = ''): Entry[] {
  const left = new Map(searched(filtered(screens, choice), query).map((s) => [s.id, s]));
  return screens.flatMap((screen) => {
    const found = left.get(screen.id);
    const states = new Set(found?.states.map((s) => s.key));
    const alone = found !== undefined && found.states.length === 0;
    const onState = screen.states.some((s) => s.current);
    const own = {
      ...{ key: screen.id, name: screen.title, onPick: screen.onPick },
      ...{ current: screen.open && !onState, listed: alone },
    };
    return [
      own,
      ...screen.states.map((s) => ({
        key: s.key,
        name: `${screen.title} · ${s.title}`,
        current: s.current,
        listed: states.has(s.key),
        onPick: s.onPick,
      })),
    ];
  });
}

/** Previous and next through what is listed. From a place that is not listed they go to the nearest;
    with `wrap` they go round from the ends. */
export function stepsThrough(screens: TreeScreen[], choice: Choice, wrap: boolean, query = ''): Steps {
  const all = entriesOf(screens, choice, query);
  const here = all.findIndex((e) => e.current);
  const listed = all.filter((e) => e.listed);
  const after = all.slice(here + 1).filter((e) => e.listed);
  const before = all.slice(0, Math.max(0, here)).filter((e) => e.listed);
  const next = after[0] ?? (wrap ? before[0] : undefined);
  const previous = before.at(-1) ?? (wrap ? after.at(-1) : undefined);
  return {
    at: listed.findIndex((e) => e.current),
    total: listed.length,
    narrowed: choice !== 'all' || query.trim() !== '',
    previous: previous?.name,
    next: next?.name,
    beside: [next, previous].map((entry) => entry?.key),
    onStep: (by) => (by > 0 ? next : previous)?.onPick(),
  };
}

/** Whether a row still waits for an approval it can have; one looked at on the parts that changed it
    does not. */
const waits = ({ mark, facts, blocked }: TreeState) => mark !== 'approved' && !blocked && (facts?.length ?? 0) > 0;

/** The next listed row after the one on view that waits for an approval, going round from the end. */
export function nextWaiting<Row extends TreeState>(rows: Row[], listed: Row[]): Row | undefined {
  const here = rows.findIndex((r) => r.current);
  // The other row of what is on view waits for the same approval.
  const same = (r: Row) => r.as !== undefined && r.as === rows[here]?.as;
  const found = new Map(listed.filter((r) => waits(r) && !r.current && !same(r)).map((r) => [r.key, r]));
  const round = [...rows.slice(here + 1), ...rows.slice(0, here + 1)];
  return round.flatMap((r) => found.get(r.key) ?? []).at(0);
}

/** As `nextWaiting`, through every screen's states that the choice and the search leave. */
export function nextState(screens: TreeScreen[], choice: Choice, query = ''): TreeState | undefined {
  // A state's id is its screen's own; here they stand in one list.
  const all = (from: TreeScreen[]) =>
    from.flatMap(({ id, states }) => states.map((s) => ({ ...s, key: `${id}/${s.key}` })));
  return nextWaiting(all(screens), all(searched(filtered(screens, choice), query)));
}

/** Chooses, and opens the first match when what is on view is not one. */
export function pickChoice(screens: TreeScreen[], choice: Choice, set: (choice: Choice) => void) {
  set(choice);
  if (choice === 'all') return;
  const listed = entriesOf(screens, choice).filter((e) => e.listed);
  if (!listed.some((e) => e.current)) listed[0]?.onPick();
}
