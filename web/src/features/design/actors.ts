/* Who a play is viewed as: the actors of flows.json, from two on. Where a link or a flow's start
   leads to a place an actor has another of, they are taken there instead. */
import { sameSpot, type Spot } from './moves.js';
import { placeOf, type Place } from './places-named.js';
import type { Actor, Design } from './model.js';

const spotOf = ({ screen, state }: Place): Spot => ({ screen: screen.id, state: state.id });

/** Whether a written place, `screen` or `screen.state`, is this one. */
function names(design: Design, written: string, spot: Spot): boolean {
  const place = placeOf(design, written);
  return place !== undefined && sameSpot(spotOf(place), spot);
}

/** The place this actor is taken to in this one's stead. */
function through(design: Design, actor: Actor | undefined, place: Place): Place {
  const spot = spotOf(place);
  const found = Object.entries(actor?.places ?? {}).find(([from]) => names(design, from, spot));
  return (found && placeOf(design, found[1])) || place;
}

/** Whether the place is the actor's start or one their places lead to. */
const drawnFor = (design: Design, { start, places = {} }: Actor, spot: Spot) =>
  [start, ...Object.values(places)].some((written) => names(design, written, spot));

/** The play as the link's `as` has it: the first actor without one, or with one the design lacks. */
export function viewing(design: Design, asked: string | null) {
  const able = design.actors.filter((a) => placeOf(design, a.start));
  const actors = able.length > 1 ? able : [];
  const actor = actors.find((a) => a.id === asked) ?? actors[0];
  return {
    actors,
    actor,
    /** Where a link or a flow's start that says `written` takes this actor. */
    leadsTo: (written: string) => {
      const place = placeOf(design, written);
      return place && through(design, actor, place);
    },
    notDrawn: (spot: Spot) => (actor && !drawnFor(design, actor, spot) ? `Not drawn for ${actor.name}` : undefined),
  };
}
