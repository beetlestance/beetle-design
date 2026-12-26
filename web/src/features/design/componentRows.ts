/* A component's row in the panel, said as a state's row is: its mark, one word or count at the end,
   and what the filter lists it under. */
import type { DesignComment, DesignReviewResponse } from '@beetle-design/contracts';
import { REASON_SHOWN, type Reason, type TreeState } from '../../components/screenRows.js';
import type { ComponentPage } from './componentSheets.js';
import { isUnfixed } from './places.js';

export const usedSaid = (screens: number | undefined): string | undefined => {
  if (screens === undefined) return undefined;
  if (screens === 0) return 'unused';
  return screens === 1 ? '1 screen' : `${screens} screens`;
};

export interface Waiting {
  open: number;
  /** A fix is there to be checked. */
  fixed: boolean;
}

/** What waits on the comments of each component, or of whatever `keyOf` says each is on. */
export function waitingBy(
  review: DesignReviewResponse | undefined,
  keyOf: (comment: DesignComment) => string | undefined = (c) => c.component,
): Map<string, Waiting> {
  const by = new Map<string, Waiting>();
  for (const c of review?.comments ?? []) {
    const key = keyOf(c);
    if (key === undefined) continue;
    const found = by.get(key) ?? { open: 0, fixed: false };
    by.set(key, {
      open: found.open + Number(isUnfixed(c)),
      fixed: found.fixed || c.status === 'fixed',
    });
  }
  return by;
}

/** What the row is listed under, the one it says first. */
function factsOf({ open, fixed }: Waiting, changed: boolean): Reason[] {
  const holds: [Reason, boolean][] = [
    ['comment', open > 0],
    ['fixed', fixed],
    ['changed', changed],
  ];
  return holds.filter(([, held]) => held).map(([fact]) => fact);
}

const together = (all: (Waiting | undefined)[]): Waiting =>
  all.reduce<Waiting>((sum, w) => ({ open: sum.open + (w?.open ?? 0), fixed: sum.fixed || w?.fixed === true }), {
    open: 0,
    fixed: false,
  });

/** A row's mark, word and count: what waits on its comments or changed, else `size`. */
export function rowSaid(
  waiting: Waiting,
  { changed, size }: { changed: boolean; size: string | undefined },
): Pick<TreeState, 'mark' | 'unsaid' | 'note' | 'hint' | 'count' | 'facts'> {
  const facts = factsOf(waiting, changed);
  const shown = facts[0] && REASON_SHOWN[facts[0]];
  const note = shown?.word ?? (waiting.open > 0 ? undefined : size);
  return {
    // Nothing to say of it: the hollow mark, without the words a screen's state has for it.
    mark: shown?.mark ?? 'undecided',
    unsaid: true,
    note,
    hint: note === size ? undefined : size,
    count: waiting.open,
    facts,
  };
}

/** A component's row says how many screens use it; a sheet's how many components are on it, and what
    waits on any of them. */
export function componentRow(
  { key, title, sheet, names }: ComponentPage,
  said: { screens: number | undefined; waiting: (Waiting | undefined)[]; changed: boolean },
): Omit<TreeState, 'current' | 'onPick'> {
  const size = sheet ? `${names.length} ${names.length === 1 ? 'component' : 'components'}` : usedSaid(said.screens);
  return { key, title, ...rowSaid(together(said.waiting), { changed: said.changed, size }) };
}
