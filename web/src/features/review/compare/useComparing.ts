/* Review while comparing: the pair on screen, its regions and the dock's mode, from the link's
   Before and the comparison index of the pair. */
import { useState } from 'react';
import type { ReviewModel, Shot } from '../model.js';
import { otherSkin } from '../selection.js';
import { useRevisionName } from '../revisions.js';
import { notHere, useComparison, useEarlier, useRegions } from './data.js';
import { isRevisionId, useCompareLink } from './link.js';
import { pairOf, type CompareIndex, type Pair } from './matching.js';
import { beforeModes, shownMode } from './modes.js';
import type { Box } from './Swipe.js';

export type CompareState = 'loading' | 'ready' | 'not-here' | 'failed' | 'same' | 'cleared';

function stateOf(query: ReturnType<typeof useComparison>, before: string, after: string): CompareState {
  if (before === after) return 'same';
  if (!isRevisionId(before)) return 'not-here';
  if (query.isError) return notHere(query.error) ? 'not-here' : 'failed';
  if (!query.data) return 'loading';
  // Before has no pictures to compare with; After's own are said on the stage.
  return query.data.before.cleared ? 'cleared' : 'ready';
}

/** Something that belongs to one shot: forgotten when the reviewer moves on. */
function useForShot<T>(shot: string | undefined) {
  const [value, set] = useState<{ shot: string | undefined; value: T }>();
  return [value?.shot === shot ? value?.value : undefined, (next: T) => set({ shot, value: next })] as const;
}

function modesOf(model: ReviewModel, pair: Pair | undefined, labels: { before: string; after: string }) {
  if (!pair) return beforeModes('removed', true, labels);
  return beforeModes(pair.kind, otherSkin(model, pair.after) !== undefined, labels);
}

/** The pair on screen, unless a removed capture is on show. */
function pairOn(index: CompareIndex | undefined, shot: Shot | undefined, removed: string | undefined, pick = 0) {
  return index && shot && !removed ? pairOf(index, shot, pick) : undefined;
}

/** The hashes of a changed pair, whose regions are worth asking for. */
function changedHashes(pair: Pair | undefined): [string | undefined, string | undefined] {
  return pair?.kind === 'changed' ? [pair.before?.sha256, pair.after.sha256] : [undefined, undefined];
}

const removedOn = (index: CompareIndex | undefined, removed: string | undefined) =>
  removed ? index?.removedByShot(removed) : undefined;

/** `toActual` sets the size to 1:1 when a region opens in Swipe. */
export function useComparing(model: ReviewModel, project: string, shot: Shot | undefined, toActual?: () => void) {
  const link = useCompareLink();
  const after = model.revision.id;
  const name = useRevisionName(project);
  const earlier = useEarlier(project, after);
  const query = useComparison(project, link.before, after);
  const [zoom, setZoom] = useForShot<Box>(shot?.id);
  const [pick, setPick] = useForShot<number>(shot?.id);
  const index = query.data;
  const pair = pairOn(index?.before.cleared ? undefined : index, shot, link.removed, pick);
  const regions = useRegions(project, ...changedHashes(pair));
  if (!link.before) return { project, link, earlier, active: undefined };
  const labels = { before: name(link.before, index?.before.label), after: name(after, model.revision.label) };
  // Before and After share the slot's viewport.
  const densityAt = (width: number) => (shot ? model.density(width, shot.viewport) : 1);
  const options = modesOf(model, pair, labels);
  const active = {
    before: link.before,
    state: stateOf(query, link.before, after),
    query,
    index,
    labels,
    densityAt,
    pair,
    removed: removedOn(index, link.removed),
    options,
    mode: shownMode(options, link.mode),
    regions,
    zoom,
    pick: pick || 0,
    setPick,
    /** Swipe at 1:1 on a region of After. */
    zoomTo: (box: Box) => {
      setZoom(box);
      if (toActual) toActual();
      link.setMode('swipe');
    },
    stop: () => link.setBefore(undefined, after),
    compareWith: (id: string) => link.setBefore(id, after),
  };
  return { project, link, earlier, active };
}

export type Comparing = NonNullable<ReturnType<typeof useComparing>['active']>;
