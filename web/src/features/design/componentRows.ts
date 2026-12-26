/* A component's row in the panel, said as a state's row is: its mark, one word or count at the end,
   and what the filter lists it under. */
import type { DesignReviewResponse } from '@beetle-design/contracts';
import { REASON_SHOWN, type Reason, type TreeState } from '../../components/screenRows.js';
import { titleOf } from './model.js';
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

/** What waits on each component's comments. */
export function waitingBy(review: DesignReviewResponse | undefined): Map<string, Waiting> {
  const by = new Map<string, Waiting>();
  for (const c of review?.comments ?? []) {
    if (c.component === undefined) continue;
    const found = by.get(c.component) ?? { open: 0, fixed: false };
    by.set(c.component, {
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

export function componentRow(
  name: string,
  said: { screens: number | undefined; waiting: Waiting | undefined; changed: boolean },
): Omit<TreeState, 'current' | 'onPick'> {
  const waiting = said.waiting ?? { open: 0, fixed: false };
  const facts = factsOf(waiting, said.changed);
  const shown = facts[0] && REASON_SHOWN[facts[0]];
  const used = usedSaid(said.screens);
  const note = shown?.word ?? (waiting.open > 0 ? undefined : used);
  return {
    key: name,
    title: titleOf(name),
    // Nothing to say of it: the hollow mark, without the words a screen's state has for it.
    mark: shown?.mark ?? 'undecided',
    unsaid: true,
    note,
    hint: note === used ? undefined : used,
    count: waiting.open,
    facts,
  };
}
