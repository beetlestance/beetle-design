import { tip } from '../../../components/HoverLabel.js';
import { useEffect, useMemo, useRef, type RefObject } from 'react';
import { useSearchParams } from 'react-router-dom';
import type { ReviewModel } from '../model.js';
import {
  activeCount,
  FILTER_LABEL,
  NO_FILTERS,
  PROBLEMS,
  readFilters,
  REVIEWS,
  writeFilters,
  type FilterCounts,
  type FilterGroup,
  type MatrixFilters,
} from './filters.js';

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

interface Option {
  value: string;
  label: string;
}

function Choices(props: {
  legend: string;
  group: FilterGroup;
  options: Option[];
  filters: MatrixFilters;
  counts: FilterCounts;
  onChange: (next: MatrixFilters) => void;
}) {
  const { legend, group, options, filters, counts, onChange } = props;
  const chosen = filters[group] as string[];
  const toggle = (value: string) => {
    const next = chosen.includes(value) ? chosen.filter((v) => v !== value) : [...chosen, value];
    onChange({ ...filters, [group]: next });
  };
  return (
    <fieldset className="mx-fgroup">
      <legend>{legend}</legend>
      {options.map((o) => {
        const count = counts[group].get(o.value) ?? 0;
        return (
          <label key={o.value} className={`mx-check${count === 0 ? ' is-zero' : ''}`}>
            <input type="checkbox" checked={chosen.includes(o.value)} onChange={() => toggle(o.value)} />
            <span className="mx-check-label">{o.label}</span> <span className="mx-count">{count.toLocaleString()}</span>
          </label>
        );
      })}
    </fieldset>
  );
}

interface CardProps {
  model: ReviewModel;
  filters: MatrixFilters;
  counts: FilterCounts;
  onChange: (next: MatrixFilters) => void;
  onClose: () => void;
  searchRef: RefObject<HTMLInputElement | null>;
}

const labelled = (values: readonly (keyof typeof FILTER_LABEL)[]) =>
  values.map((value) => ({ value, label: FILTER_LABEL[value] }));

/** The floating filter card on the left (viewer plan): search, then each group with how many
    cases (for skins and viewports, shots) each choice would show. Escape closes it. */
export function FilterCard({ model, filters, counts, onChange, onClose, searchRef }: CardProps) {
  const sections = useMemo(() => [...new Set(model.cases.map((c) => c.section))], [model]);
  const shared = { filters, counts, onChange };
  const card = useRef<HTMLElement>(null);
  // Escape anywhere in the card, the search field included, closes it.
  useEffect(() => {
    const el = card.current;
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      event.stopPropagation();
      onClose();
    };
    el?.addEventListener('keydown', onKey);
    return () => el?.removeEventListener('keydown', onKey);
  }, [onClose]);
  return (
    <section id="matrix-filters" className="mx-filters" aria-label="Filters" ref={card}>
      <div className="mx-fhead">
        <h2>Filters</h2>
        <button
          type="button"
          className="dock-btn"
          disabled={activeCount(filters) === 0}
          onClick={() => onChange(NO_FILTERS)}
        >
          Clear
        </button>
        <button
          type="button"
          className="icon-btn"
          aria-label="Close filters"
          {...tip('Close filters (Escape)')}
          onClick={onClose}
        >
          ×
        </button>
      </div>
      <input
        ref={searchRef}
        type="search"
        className="mx-search"
        aria-label="Search cases"
        placeholder="Title, id, note or board"
        value={filters.q}
        maxLength={200}
        onChange={(event) => onChange({ ...filters, q: event.target.value })}
      />
      <Choices legend="Problems" group="problems" options={labelled(PROBLEMS)} {...shared} />
      <Choices legend="Review" group="reviews" options={labelled(REVIEWS)} {...shared} />
      <Choices
        legend="Skin"
        group="skins"
        options={model.skins.map((s) => ({ value: s.id, label: s.label }))}
        {...shared}
      />
      <Choices
        legend="Viewport"
        group="viewports"
        options={model.viewports.map((v) => ({ value: v.id, label: v.label }))}
        {...shared}
      />
      <Choices legend="Section" group="sections" options={sections.map((s) => ({ value: s, label: s }))} {...shared} />
    </section>
  );
}
