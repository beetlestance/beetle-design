/* How a row of the side panel says where it stands: what it is listed under, its mark and its words.
   Pure. */
import { REASON_SHOWN, type Reason } from '../../components/screenRows.js';
import type { Standing, Stood } from './standing.js';

/** How a change is said where it is not plainly one. */
export type How = 'may have changed' | 'changed, hidden';

/** What holds of a state. One that may have changed is listed as changed until it is settled. A lapsed
    state that did not change itself is to be approved again. */
export function factsOf(
  { status, open, fixed }: Stood,
  found: { differs: boolean; lapsed: boolean; how: How | undefined },
): Reason[] {
  const { lapsed, how } = found;
  const differs = found.differs || how === 'may have changed';
  const facts: [Reason, boolean][] = [
    ['comment', open > 0],
    ['fixed', fixed],
    ['changed', differs],
    ['again', lapsed && !differs],
    ['hidden', how === 'changed, hidden'],
    ['undecided', status === 'undecided' && !lapsed],
  ];
  return facts.filter(([, holds]) => holds).map(([fact]) => fact);
}

/** A state's mark and the words at its right: the first that holds, unless it is approved, then what
    is off about it. `how` takes the place of "changed", and is said of an approved one too. */
export function shownAs(status: Standing, facts: Reason[], off: string | undefined, how?: How) {
  const [first] = status === 'approved' ? [] : facts;
  const shown = first && REASON_SHOWN[first];
  // What is first said of it is that it changed, or nothing is: then how says it, not the mark.
  const own = first === undefined || first === 'changed' || first === 'hidden' ? how : undefined;
  const said = [own ?? shown?.word, off].filter(Boolean).join(' · ');
  return { ...markOf(status, first, own), note: said || undefined, facts };
}

const markOf = (status: Standing, first: Reason | undefined, own: How | undefined) => ({
  mark: first ? REASON_SHOWN[first].mark : status,
  unsaid: own !== undefined && first !== undefined,
});
