import { useMemo } from 'react';
import { useSearchParams } from 'react-router-dom';
import type { ReviewModel } from '../model.js';
import { readFilters, writeFilters, type MatrixFilters } from './filters.js';

/** The filters in the link, and a setter that replaces them there (no new history entry). */
export function useFilters(model: ReviewModel): [MatrixFilters, (next: MatrixFilters) => void] {
  const [params, setParams] = useSearchParams();
  const filters = useMemo(() => readFilters(params, model), [params, model]);
  return [filters, (next) => setParams(writeFilters(params, next), { replace: true })];
}

/** The query key that keeps "more viewports" open in a shared or reloaded link. */
export const FOLD_PARAM = 'more';

/** Whether the folded viewports are open (`more=1` in the link; a fresh visit starts folded),
    and a toggle that replaces the link like the filters do. */
export function useFold(): [boolean, () => void] {
  const [params, setParams] = useSearchParams();
  const unfolded = params.get(FOLD_PARAM) === '1';
  const toggle = () => {
    const next = new URLSearchParams(params);
    if (unfolded) next.delete(FOLD_PARAM);
    else next.set(FOLD_PARAM, '1');
    setParams(next, { replace: true });
  };
  return [unfolded, toggle];
}
