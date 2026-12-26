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
export type Reason = 'comment' | 'fixed' | 'changed' | 'again' | 'undecided';
export type Choice = 'all' | Reason;

export const CHOICE_NAMES: Record<Choice, string> = {
  all: 'All',
  comment: 'Open comments',
  fixed: 'Fixed, check it',
  changed: 'Changed',
  again: 'Approve again',
  undecided: 'Not decided',
};

/** How a row says its reason: its mark, and a word where the mark and count do not say it. */
export const REASON_SHOWN: Record<Reason, { mark: TreeMark; word?: string }> = {
  comment: { mark: 'changes' },
  fixed: { mark: 'fixed', word: 'fixed' },
  changed: { mark: 'changed', word: 'changed' },
  again: { mark: 'undecided', word: 'approve again' },
  undecided: { mark: 'undecided' },
};

/** Said on a screen's own row, and where a choice leaves nothing. */
const SCREEN_WORDS: Record<Reason, string> = {
  comment: 'open comment',
  fixed: 'fixed',
  changed: 'changed',
  again: 'approve again',
  undecided: 'not decided',
};

export const NOTHING_SAID: Record<Reason, string> = {
  comment: 'No open comments.',
  fixed: 'Nothing to check.',
  changed: 'Nothing changed.',
  again: 'Nothing to approve again.',
  undecided: 'Nothing left to decide.',
};

export interface TreeState {
  key: string;
  title: string;
  current: boolean;
  mark?: TreeMark | undefined;
  /** Open comments. */
  count?: number | undefined;
  /** Said at the right: "fixed", "changed", "fails", "not in the design". */
  note?: string | undefined;
  /** The mark is not said in words: the note and the count say all there is. */
  unsaid?: boolean | undefined;
  /** The row's hover label. */
  hint?: string | undefined;
  /** What it is listed under, besides All. */
  facts?: readonly Reason[] | undefined;
  /** Could not be compared: listed under Changed, not counted. */
  unread?: boolean | undefined;
  /** The one part that alone changed it: it is listed under that part's row. */
  part?: string | undefined;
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
  onPick: () => void;
  states: TreeState[];
}

/** The row for the states one part alone changed, above the screens. */
export interface PartRow {
  /** The part, as its states name it. */
  key: string;
  title: string;
  mark: TreeMark;
  /** "5 states", or "approved". */
  note: string;
  /** The part itself is on view. */
  current: boolean;
  open: boolean;
  onPick: () => void;
  onToggle: () => void;
}

export type PartGroup = PartRow & { screens: TreeScreen[] };

/** What screens are held against for Changed; without it nothing is found changed. */
export interface Since {
  /** "v10". */
  label: string;
  /** What Changed says of itself, where it is not "Changed since" a version. */
  said?: string | undefined;
  /** Some screen is still being compared, so the count is not settled. */
  settling: boolean;
  /** Some state could not be compared. */
  unread?: boolean;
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

/** The screens' states apart: under each part's row those it alone changed, then the rest. A closed
    row that holds the state on view stands in for it. */
export function byPart(screens: TreeScreen[], parts: readonly PartRow[]) {
  const groups = parts.flatMap((part): PartGroup[] => {
    const inside = screens.flatMap((screen) => {
      const states = screen.states.filter((s) => s.part === part.key);
      return states.length > 0 ? [{ ...screen, states }] : [];
    });
    const holdsPlace = !part.open && inside.some((screen) => screen.states.some((s) => s.current));
    return inside.length > 0 ? [{ ...part, current: part.current || holdsPlace, screens: inside }] : [];
  });
  const taken = new Set(groups.map((g) => g.key));
  const rest = screens.flatMap((screen) => {
    const states = screen.states.filter((s) => s.part === undefined || !taken.has(s.part));
    if (states.length === screen.states.length) return [screen];
    return states.length > 0 ? [{ ...screen, states }] : [];
  });
  return { groups, rest };
}

const wordsOf = (query: string) => query.toLowerCase().split(/\s+/).filter(Boolean);
const holdsAll = (words: string[], text: string) => words.every((w) => text.toLowerCase().includes(w));

/** What the search leaves of the parts' rows, opened: all of one whose own name holds every word. */
export function searchedParts(groups: PartGroup[], query: string): PartGroup[] {
  const words = wordsOf(query);
  if (words.length === 0) return groups;
  return groups.flatMap((group) => {
    const screens = holdsAll(words, group.title) ? group.screens : searched(group.screens, query);
    return screens.length > 0 ? [{ ...group, open: true, screens }] : [];
  });
}

/** What the search leaves: a state where its name and its screen's hold every word, and all of a
    screen whose own name does. */
export function searched(screens: TreeScreen[], query: string): TreeScreen[] {
  const words = wordsOf(query);
  if (words.length === 0) return screens;
  const has = (text: string) => holdsAll(words, text);
  return screens.flatMap((screen) => {
    if (has(screen.title)) return [{ ...screen, open: true }];
    const states = screen.states.filter((s) => has(`${screen.title} ${s.title}`));
    return states.length > 0 ? [{ ...screen, open: true, states }] : [];
  });
}

/** How many rows a choice counts: states, or a screen listed by itself. */
export function countOf(screens: TreeScreen[], choice: Choice): number {
  return filtered(screens, choice).reduce((n, screen) => {
    if (screen.states.length === 0) return n + 1;
    const counted = choice === 'all' ? screen.states : screen.states.filter((s) => holds(s, choice));
    return n + counted.length;
  }, 0);
}

const waits = (state: TreeState) => holds(state, 'comment') || holds(state, 'fixed');

/** The states with an open comment or a fix to check, each once; a screen that holds one by itself
    counts as one. */
export const waitingIn = (screens: TreeScreen[]) =>
  screens.reduce((n, screen) => {
    const alone = screen.own?.some((r) => r === 'comment' || r === 'fixed') ? 1 : 0;
    return n + (screen.states.filter(waits).length || alone);
  }, 0);

/** The choice in force: without a comparison Changed says nothing, so all is shown. */
export const choiceIn = (screens: TreeScreen[], choice: Choice, since: Since | undefined): Choice =>
  choice === 'changed' && !since && countOf(screens, choice) === 0 ? 'all' : choice;

interface Entry {
  name: string;
  current: boolean;
  listed: boolean;
  onPick: () => void;
}

/** Every screen and state in order, with whether the choice lists it. */
function entriesOf(screens: TreeScreen[], choice: Choice): Entry[] {
  const left = new Map(filtered(screens, choice).map((s) => [s.id, s]));
  return screens.flatMap((screen) => {
    const found = left.get(screen.id);
    const states = new Set(found?.states.map((s) => s.key));
    const alone = found !== undefined && found.states.length === 0;
    const onState = screen.states.some((s) => s.current);
    const own = { name: screen.title, current: screen.open && !onState, listed: alone, onPick: screen.onPick };
    return [
      own,
      ...screen.states.map((s) => ({
        name: `${screen.title} · ${s.title}`,
        current: s.current,
        listed: states.has(s.key),
        onPick: s.onPick,
      })),
    ];
  });
}

/** A part's row is one stop, and each of its states one more while it is open. */
const partEntries = (groups: PartGroup[]): Entry[] =>
  groups.flatMap(({ title, current, open, onPick, screens }) => [
    { name: title, current, listed: true, onPick },
    ...(open ? screens : []).flatMap((screen) =>
      screen.states.map((s) => ({
        name: `${screen.title} · ${s.title}`,
        current: s.current,
        listed: true,
        onPick: s.onPick,
      })),
    ),
  ]);

/** Previous and next through what is listed. From a place that is not listed they go to the nearest;
    with `wrap` they go round from the ends. */
export function stepsThrough(
  screens: TreeScreen[],
  choice: Choice,
  wrap: boolean,
  parts: readonly PartRow[] = [],
): Steps {
  const { groups, rest } = byPart(screens, parts);
  const all = [...partEntries(groups), ...entriesOf(rest, choice)];
  const here = all.findIndex((e) => e.current);
  const listed = all.filter((e) => e.listed);
  const after = all.slice(here + 1).filter((e) => e.listed);
  const before = all.slice(0, Math.max(0, here)).filter((e) => e.listed);
  const next = after[0] ?? (wrap ? before[0] : undefined);
  const previous = before.at(-1) ?? (wrap ? after.at(-1) : undefined);
  return {
    at: listed.findIndex((e) => e.current),
    total: listed.length,
    narrowed: choice !== 'all',
    ...(groups.length > 0 && { noun: 'row' as const }),
    previous: previous?.name,
    next: next?.name,
    onStep: (by) => (by > 0 ? next : previous)?.onPick(),
  };
}

/** Chooses, and opens the first match when what is on view is not one. */
export function pickChoice(screens: TreeScreen[], choice: Choice, set: (choice: Choice) => void) {
  set(choice);
  if (choice === 'all') return;
  const listed = entriesOf(screens, choice).filter((e) => e.listed);
  if (!listed.some((e) => e.current)) listed[0]?.onPick();
}
