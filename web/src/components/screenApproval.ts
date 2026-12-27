/* Approving a whole screen, the same on both sides: what the panel's foot says of it, and where the
   view goes once none of its states is left. */
import { useEffect, useState } from 'react';
import type { Approving } from './ApproveFoot.js';
import { goingOn } from './approveNext.js';

export const statesSaid = (n: number) => (n === 1 ? '1 state' : `${n} states`);

export interface ScreenLeft {
  total: number;
  /** States that wait and can be approved. */
  waiting: number;
  /** States that cannot be: they do not load, or have no screenshot. */
  cannot: number;
}

/** How many states are approved, and why any cannot be: "1 does not load". */
function besideOf({ total, waiting, cannot }: ScreenLeft, why: [one: string, more: string]) {
  const approved = `${total - waiting - cannot} of ${total} states ${total === 1 ? 'is' : 'are'} approved`;
  return cannot > 0 ? `${approved}, ${cannot} ${why[cannot === 1 ? 0 : 1]}` : approved;
}

/** The foot's words for a screen; the button approves what waits. */
export function screenFoot(
  left: ScreenLeft,
  cannotSaid: [one: string, more: string],
): Pick<Approving, 'approved' | 'approvedAs' | 'beside' | 'label'> {
  const { total, waiting, cannot } = left;
  return {
    approved: waiting + cannot === 0 ? {} : undefined,
    approvedAs: `Approved, ${total === 1 ? 'its one state' : `all ${total} states`}`,
    beside: besideOf(left, cannotSaid),
    label: waiting > 0 ? `Approve ${statesSaid(waiting)}` : 'Approve',
  };
}

/** Goes on to the next that waits, once an approval of the screen is saved. Which that is is known
    once the review is read again and none is left here: before that it is a state of this screen,
    just approved. */
export function useGoingOnAfter(left: number) {
  const [from, setFrom] = useState<string>();
  useEffect(() => {
    if (left > 0 || from === undefined) return;
    setFrom(undefined);
    // After the panel's list has said which it is.
    setTimeout(() => window.location.href === from && goingOn()());
  }, [left, from]);
  return (href: string) => setFrom(href);
}
