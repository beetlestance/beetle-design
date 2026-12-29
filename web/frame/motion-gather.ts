/* A move being gathered: what starts moving with a press, or with the load it leads to. */
import { effectOf } from './motion-moving.js';
import { namesOn, type Names } from './motion-named.js';
import type { LoadPayload } from './protocol.js';

/** A page that was drawn, and the shared content it was drawn from. */
export interface Page {
  payload: LoadPayload;
  shared: number;
}

export interface Gathering {
  /** What was already going before it. */
  before: Set<Animation>;
  found: Set<Animation>;
  from?: Page | undefined;
  /** The view transition names of the page before, read while it is there. */
  names?: Names | undefined;
}

/** Another screen or state: what a load must change for it to be a move. */
export const moved = (from: LoadPayload, to: LoadPayload) =>
  from.screenPath !== to.screenPath || from.open !== to.open || from.state !== to.state;

export const gathering = (before = new Set(document.getAnimations()), from?: Page): Gathering => ({
  before,
  found: new Set(),
  from,
});

/** Adds what is going now that was not before; keeps what is still on the page. */
export function gather({ before, found }: Gathering) {
  for (const animation of document.getAnimations()) if (!before.has(animation)) found.add(animation);
  for (const animation of found) if (effectOf(animation)?.target?.isConnected === false) found.delete(animation);
}

/** The move a load makes, from where it was drawn and from the press that led to it, if one did;
    none outside Play, on its first page or where the place stays. */
export function arrivingAt(next: Page, at: Page | undefined, press: Gathering | undefined): Gathering | undefined {
  if (!at?.payload.run || !next.payload.run || !moved(at.payload, next.payload)) return undefined;
  const made = gathering(press?.before, at);
  if (press) made.found = press.found;
  // The page before is still on screen: what only it has is found now or not at all.
  if (next.payload.move !== undefined) made.names = namesOn(at.payload.screenPath);
  return made;
}
