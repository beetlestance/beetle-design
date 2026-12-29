/* A flow's steps: which of them a play has come to, and which control on the page leads on. Pure. */
import { resolve, type Actor, type Model, type Step } from '@beetle-design/contracts/interactions';
import type { Press } from '../../../frame/play-protocol.js';
import { sameSpot, type Spot } from './moves.js';

/** The step a play is at on arriving here: the first later one that is this place, else the one it
    had; with nothing had, the first that is this place, else the start. */
export function reachedAt(places: readonly Spot[], here: Spot, reached: number | undefined): number {
  const found = places.findIndex((place, i) => i > (reached ?? -1) && sameSpot(place, here));
  return found < 0 ? (reached ?? 0) : found;
}

/** A step's press, and the outcome it asks for. */
export const stepOf = (step: Step) => (typeof step === 'string' ? { do: step, result: undefined } : step);

export interface Stepping {
  model: Model;
  /** The places, as the one viewed as goes through them. */
  places: readonly Spot[];
  steps: readonly Step[];
  reached: number;
  here: Spot;
  came: { played?: number; from?: Spot };
  actor: Actor | undefined;
}

/** Whether the press goes to the place, with the outcome named. */
function leads({ model, here, came, actor }: Stepping, press: string, target: Spot, result?: string): boolean {
  const behind = (came.played ?? 0) > 0;
  const found = resolve(model, { ...here, press, result, actor, from: behind ? came.from : undefined });
  return found.ok && (!found.back || behind) && sameSpot(found.to, target);
}

/** The control to ring, one in view before one that is not: it leads to the next step, or else back
    to the last one reached; off both, everything that can be pressed. The one the flow names comes
    first among those that lead the same way. */
export function targetsTo(stepping: Stepping, presses: Press[]): Press[] {
  const { places, steps, reached } = stepping;
  const next = steps[reached] === undefined ? undefined : stepOf(steps[reached]);
  for (const at of [reached + 1, reached]) {
    const target = places[at];
    if (!target) continue;
    const onward = at > reached ? next : undefined;
    const found = presses.filter(({ press }) =>
      leads(stepping, press, target, onward?.do === press ? onward.result : undefined),
    );
    const named = found.filter(({ press }) => press === onward?.do);
    const best = named.length > 0 ? named : found;
    const one = best.find((press) => !press.off) ?? best[0];
    if (one) return [one];
  }
  return presses;
}
