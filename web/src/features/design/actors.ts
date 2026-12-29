/* Who a play is viewed as: the actors of flows.json, from two on. Where an interaction or a flow's
   start leads to a place an actor has another of, they are taken there instead. */
import {
  drawnFor,
  insteadOf,
  modelOf,
  placeFor,
  spotOf,
  walk,
  type Actor,
} from '@beetle-design/contracts/interactions';
import type { Design, Flow } from './model.js';
import { sameSpot, type Spot } from './moves.js';
import { placeOf } from './places-named.js';

/** The play as the link's `as` has it: the first actor without one, or with one the design lacks. */
export function viewing(design: Design, asked: string | null) {
  const model = modelOf(design.interactions, design.screens);
  const able = design.actors.filter((a) => spotOf(model, a.start));
  const actors: Actor[] = able.length > 1 ? able : [];
  const actor = actors.find((a) => a.id === asked) ?? actors[0];
  return {
    model,
    actors,
    actor,
    /** Where a flow's start that says `written` takes this actor. */
    leadsTo: (written: string) => {
      const spot = placeFor(model, actor, written);
      return spot && placeOf(design, `${spot.screen}.${spot.state}`);
    },
    /** Where an interaction is made: a state that is drawn for them, one they are not taken from
        before the others. */
    startsAt: (screen: string, states: readonly string[]): Spot => {
      const spots = states.map((state) => ({ screen, state }));
      const kept = spots.filter((spot) => sameSpot(spot, insteadOf(model, actor, spot)));
      const taken = [...kept, ...spots].map((spot) => insteadOf(model, actor, spot));
      return taken.find((spot) => !actor || drawnFor(model, actor, spot)) ?? (taken[0] as Spot);
    },
    /** Not said of a place the flow played leads to: the flow draws it for them. */
    notDrawn: (spot: Spot, flow: Flow | undefined) =>
      !actor || drawnFor(model, actor, spot) || (flow && walk(model, flow, actor).places.some((p) => sameSpot(p, spot)))
        ? undefined
        : `Not drawn for ${actor.name}`,
  };
}
