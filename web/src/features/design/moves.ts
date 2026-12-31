/* A move of Play: from one screen and state to another by a link, with the motion it went by; how it
   is said, and why it cannot be shown. */
import { useSyncExternalStore } from 'react';
import type { DesignComment } from '@beetle-design/contracts';
import type { LoadPayload } from '../../../frame/protocol.js';
import type { Spot } from '@beetle-design/contracts/interactions';
import { drawingOf, stateName, titleOf, type Design, type Look } from './model.js';
import { defaultState, placeOf } from './places-named.js';

export type Move = NonNullable<DesignComment['move']>;
export type { Spot };

export const sameSpot = (a: Spot, b: Spot) => a.screen === b.screen && a.state === b.state;

/** The place as a comment's move keeps it, without what was laid over it. */
export const plainSpot = ({ screen, state }: Spot): Move['from'] => ({ screen, state });

/** A place as text, with what is laid over it. */
export const viewKey = ({ screen, state, over = [] }: Spot) => [`${screen}.${state}`, ...over].join('+');

const written = ({ screen, state }: Spot) => `${screen}.${state}`;

/** The screen and state a spot names; undefined when the version lacks it. */
export const placeAt = (design: Design, spot: Spot) => placeOf(design, written(spot));

/** "Task detail", or "Inbox, menu open". */
export function placeSaid(design: Design, spot: Spot): string {
  const place = placeAt(design, spot);
  const plain = place && place.state === defaultState(place.screen);
  return plain ? place.screen.title : `${titleOf(spot.screen)}, ${stateName(spot.state)}`;
}

/** "Inbox to Task detail, slide left". */
export function moveSaid(design: Design, { from, to, motion }: Move): string {
  const by = motion === undefined ? '' : `, ${motion.replaceAll('-', ' ')}`;
  return `${placeSaid(design, from)} to ${placeSaid(design, to)}${by}`;
}

const REDUCED = '(prefers-reduced-motion: reduce)';

const subscribe = (changed: () => void) => {
  const query = window.matchMedia?.(REDUCED);
  query?.addEventListener('change', changed);
  return () => query?.removeEventListener('change', changed);
};

const reduced = () => window.matchMedia?.(REDUCED).matches === true;

/** Why nothing moves here, whatever the design says (frame/transition.ts); undefined when it does. */
export function useStillness(): string | undefined {
  const still = useSyncExternalStore(subscribe, reduced);
  if (still) return 'Reduced motion is on: nothing moves';
  return 'startViewTransition' in document ? undefined : 'This browser shows no motion';
}

/** Why this move cannot be shown again in this version. */
export function unshown(design: Design, move: Move): string | undefined {
  if (!placeAt(design, move.from) || !placeAt(design, move.to)) return 'This move is not in this version';
  return move.motion === undefined ? 'This move has no motion' : undefined;
}

/** What a frame draws first, and by what it then moves to the page it has. */
export interface Replay {
  before: Omit<LoadPayload, 'key'>;
  motion: string | undefined;
  done: () => void;
}

/** The replay asked for, for the frame drawing `look`: nothing unless that is where the move went. */
export function replayOf(
  design: Design,
  play: { asked: Move | undefined; replayed: () => void } | undefined,
  look: Look,
): Replay | undefined {
  const asked = play?.asked;
  if (!asked || !sameSpot(asked.to, { screen: look.screen.id, state: look.state.id })) return undefined;
  const from = placeAt(design, asked.from);
  const drawing = from && drawingOf(design, { ...look, screen: from.screen, state: from.state });
  if (!drawing?.ok) return undefined;
  return { before: drawing.payload, motion: asked.motion, done: play.replayed };
}
