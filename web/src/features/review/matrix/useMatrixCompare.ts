/* Matrix's side of the comparison: the link's Before, its index, and Changed since on or off.
   Turning it on with no Before picks the previous revision. */
import { useMemo } from 'react';
import { notHere, useBeforeModel, useComparison, useEarlier } from '../compare/data.js';
import { isRevisionId, useCompareLink, CHANGED_PARAM } from '../compare/link.js';
import type { ReviewModel } from '../model.js';
import { useRevisionName } from '../revisions.js';
import { changesView } from './changes.js';
import type { MatrixFilters } from './filters.js';

export type MatrixCompareState = 'off' | 'only' | 'not-here' | 'failed' | 'loading' | 'ready';

function stateOf(
  before: string | undefined,
  total: number | undefined,
  query: ReturnType<typeof useComparison>,
): MatrixCompareState {
  if (total === 1) return 'only';
  if (!before) return 'off';
  if (!isRevisionId(before) || notHere(query.error)) return 'not-here';
  if (query.isError) return 'failed';
  return query.data ? 'ready' : 'loading';
}

const hasRemoved = (index: { removed: unknown[] } | undefined) => index !== undefined && index.removed.length > 0;

export function useMatrixCompare(
  model: ReviewModel,
  project: string,
  filters: MatrixFilters,
  setFilters: (next: MatrixFilters) => void,
) {
  const link = useCompareLink();
  const after = model.revision.id;
  const name = useRevisionName(project);
  const earlier = useEarlier(project, after);
  // Off with no Before, the previous revision is compared, to say how many shots changed.
  const query = useComparison(project, link.before ?? earlier.previous?.id, after);
  const index = query.data;
  const on = filters.changed && link.before !== undefined;
  const beforeModel = useBeforeModel(project, link.before, on && hasRemoved(index)).data;
  const view = useMemo(
    () => (on && index ? changesView(index, model, beforeModel) : undefined),
    [on, index, model, beforeModel],
  );
  const state = stateOf(link.before, earlier.list.total, query);
  const previous = earlier.previous && {
    ...earlier.previous,
    label: name(earlier.previous.id, earlier.previous.label),
  };
  return {
    state,
    on,
    index,
    view,
    beforeModel,
    query,
    previous,
    label: link.before ? name(link.before, index?.before.label) : previous?.label,
    before: link.before,
    turnOn: () => {
      if (link.before) setFilters({ ...filters, changed: true });
      else if (earlier.previous) link.setBefore(earlier.previous.id, after, { [CHANGED_PARAM]: '1' });
    },
    turnOff: () => setFilters({ ...filters, changed: false }),
    compareWith: (id: string) => link.setBefore(id, after),
  };
}

export type MatrixCompare = ReturnType<typeof useMatrixCompare>;
