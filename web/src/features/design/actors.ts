/* Who a play is viewed as: the actors of flows.json, from two on. Where an interaction or a flow's
   start leads to a place an actor has another of, they are taken there instead. */
import { drawnFor, modelOf, placeFor, spotOf, type Actor } from '@beetle-design/contracts/interactions';
import type { Design } from './model.js';
import type { Spot } from './moves.js';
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
    notDrawn: (spot: Spot) => (actor && !drawnFor(model, actor, spot) ? `Not drawn for ${actor.name}` : undefined),
  };
}
