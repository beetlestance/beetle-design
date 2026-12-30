import { useEffect, useRef } from 'react';
import { remember, seen } from '../../components/pictures.js';
import type { Unit } from '../sides/pairing.js';
import type { ReviewModel, Shot } from './model.js';
import { sameLook } from './screens.js';
import { currentShot } from './selection.js';

/** Fetched and decoded, and kept so by the caller holding the image. */
async function decoded(src: string, priority: 'auto' | 'low'): Promise<HTMLImageElement> {
  const image = new Image();
  image.fetchPriority = priority;
  image.src = src;
  await image.decode();
  return image;
}

/** The screenshot a step to this state would open. */
function pictureOf(model: ReviewModel, unit: Unit | undefined, now: Shot | undefined): string | undefined {
  if (!unit?.item) return undefined;
  const shot = sameLook(model, unit.item, now) ?? currentShot(model, unit.item.id, null);
  return shot && model.picture(shot).src;
}

/** Loads the screenshots a step away, the next one first, so that they are there at once. They wait for
    the one on view, and only these two are held: stepping on lets go of the others. */
export function useNeighbours(
  model: ReviewModel,
  now: Shot | undefined,
  units: readonly Unit[],
  beside: readonly (string | undefined)[] = [],
) {
  const held = useRef(new Map<string, HTMLImageElement>());
  const here = now && model.picture(now).src;
  const wanted = beside.flatMap(
    (key) =>
      pictureOf(
        model,
        units.find((u) => u.key === key),
        now,
      ) ?? [],
  );
  const list = wanted.join('\n');
  useEffect(() => {
    if (here === undefined || list === '') return;
    let left = false;
    const sources = list.split('\n');
    const load = async () => {
      if (!seen(here)) await decoded(here, 'auto');
      for (const old of held.current.keys()) if (!sources.includes(old)) held.current.delete(old);
      for (const src of sources) {
        if (left) return;
        if (held.current.has(src)) continue;
        held.current.set(src, await decoded(src, 'low'));
        remember(src);
      }
    };
    // One that does not load says so when it is opened.
    void load().catch(() => undefined);
    return () => {
      left = true;
    };
  }, [here, list]);
}
