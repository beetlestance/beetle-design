/* How a row of the side panel says where it stands: what it is listed under, its mark and its words.
   Pure. */
import { REASON_SHOWN, type Reason } from '../../components/screenRows.js';
import type { Standing, Stood } from './standing.js';

/** What holds of a state. A lapsed state that did not change itself is to be approved again. */
export function factsOf({ status, open, fixed }: Stood, differs: boolean, lapsed: boolean): Reason[] {
  const facts: [Reason, boolean][] = [
    ['comment', open > 0],
    ['fixed', fixed],
    ['changed', differs],
    ['again', lapsed && !differs],
    ['undecided', status === 'undecided' && !lapsed],
  ];
  return facts.filter(([, holds]) => holds).map(([fact]) => fact);
}

/** A state's mark and the words at its right: the first that holds, unless it is approved, then what
    is off about it. */
export function shownAs(status: Standing, facts: Reason[], off: string | undefined) {
  const [first] = status === 'approved' ? [] : facts;
  const shown = first && REASON_SHOWN[first];
  const note = [shown?.word, off].filter(Boolean).join(' · ');
  return { mark: shown?.mark ?? status, note: note || undefined, facts };
}
