/* A flow's steps: which of them a play has come to, and which control on the page leads on. Pure. */
import { BACK } from '@beetle-design/contracts/links';
import type { Press } from '../../../frame/play-protocol.js';
import type { Design } from './model.js';
import { sameSpot, type Spot } from './moves.js';
import { defaultState, type Place } from './places-named.js';

/** The step a play is at on arriving here: the first later one that is this place, else the one it
    had; with nothing had, the first that is this place, else the start. */
export function reachedAt(steps: readonly Spot[], here: Spot, reached: number | undefined): number {
  const found = steps.findIndex((step, i) => i > (reached ?? -1) && sameSpot(step, here));
  return found < 0 ? (reached ?? 0) : found;
}

export interface Stepping {
  design: Design;
  /** The places, as the one viewed as goes through them. */
  steps: readonly Spot[];
  reached: number;
  here: Spot;
  came: { played?: number; from?: Spot };
  /** Where a link that says `written` takes the one viewed as. */
  leadsTo: (written: string) => Place | undefined;
}

/** Whether a link that says `to` goes to the place. */
function goes({ came, leadsTo }: Stepping, to: string, target: Spot): boolean {
  if (to === BACK) return (came.played ?? 0) > 0 && came.from !== undefined && sameSpot(came.from, target);
  const place = leadsTo(to);
  return place !== undefined && sameSpot({ screen: place.screen.id, state: place.state.id }, target);
}

/** Whether a trigger that opens `opens` leads to the place: it opens it or, pressed again, closes what
    is open. Of the states with one start condition the first is meant (useReviewView.ts). */
function toggles({ design, here }: Stepping, opens: string, target: Spot): boolean {
  const screen = design.screens.find((s) => s.id === here.screen);
  if (!screen || target.screen !== screen.id) return false;
  const closes = screen.states.find((s) => s.id === here.state)?.open === opens;
  const next = closes ? defaultState(screen) : screen.states.find((s) => s.open === opens);
  return next?.id === target.state;
}

function leads(stepping: Stepping, { to, opens }: Press, target: Spot): boolean {
  if (to !== null) return goes(stepping, to, target);
  return opens !== null && toggles(stepping, opens, target);
}

/** The control to ring, one in view before one that is not: it leads to the next step, or else back
    to the last one reached; off both, everything that can be pressed. */
export function targetsTo(stepping: Stepping, presses: Press[]): Press[] {
  const { steps, reached } = stepping;
  for (const target of [steps[reached + 1], steps[reached]]) {
    if (!target) continue;
    const found = presses.filter((press) => leads(stepping, press, target));
    const one = found.find((press) => !press.off) ?? found[0];
    if (one) return [one];
  }
  return presses;
}
