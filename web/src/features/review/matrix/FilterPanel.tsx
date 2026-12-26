/* The implementation's side of the Matrix's filter panel: as the design's, then the changes between
   revisions, with the kinds of problem that only screenshots have. */
import { useEffect, useRef, type ReactNode, type RefObject } from 'react';
import { ChipGroup, MatrixPanel, type Chip } from '../../sides/MatrixPanel.js';
import { useSides } from '../../sides/context.js';
import { useSizes, type Size } from '../../sides/sizes.js';
import type { ReviewModel } from '../model.js';
import {
  FILTER_LABEL,
  kindInBundle,
  PROBLEMS,
  problemsOnly,
  REVIEWS,
  toggleOn,
  type FilterCounts,
  type MatrixFilters,
} from './filters.js';

type Change = (next: MatrixFilters) => void;

/** Under Show, while problems only: the kinds of problem, each with how many cases it would show.
    None chosen is any problem the case list names. */
function Kinds(props: { model: ReviewModel; filters: MatrixFilters; counts: FilterCounts; onChange: Change }) {
  const { model, filters, counts, onChange } = props;
  if (!problemsOnly(filters)) return null;
  const chips = PROBLEMS.filter((p) => filters.problems.includes(p) || kindInBundle(model, p)).map((p) => ({
    key: p,
    label: FILTER_LABEL[p],
    pressed: filters.problems.includes(p),
    count: counts.problems.get(p) ?? 0,
    onPick: () =>
      onChange({
        ...filters,
        show: 'problems',
        problems: filters.problems.includes(p) ? filters.problems.filter((v) => v !== p) : [...filters.problems, p],
      }),
  }));
  return <ChipGroup legend="Problems" chips={chips} />;
}

/** One review state, or Any. */
function reviewChips(filters: MatrixFilters, onChange: Change): Chip[] {
  const chosen = filters.reviews;
  return [
    { key: 'any', label: 'Any', pressed: chosen.length === 0, onPick: () => onChange({ ...filters, reviews: [] }) },
    ...REVIEWS.map((r) => ({
      key: r,
      label: FILTER_LABEL[r],
      pressed: chosen.includes(r),
      onPick: () => onChange({ ...filters, reviews: [r] }),
    })),
  ];
}

/** Themes, sizes or screens: toggles, all on by default. */
function several(
  group: 'skins' | 'viewports' | 'sections',
  options: { id: string; label: string }[],
  filters: MatrixFilters,
  onChange: Change,
): Chip[] {
  const chosen = filters[group];
  const ids = options.map((o) => o.id);
  return options.map((o) => ({
    key: o.id,
    label: o.label,
    pressed: chosen.length === 0 || chosen.includes(o.id),
    onPick: () => onChange({ ...filters, [group]: toggleOn(ids, chosen, o.id) }),
  }));
}

/** The sizes, with the design's that no screenshot has: their columns stand empty. */
function sizeChips(sizes: Size[], model: ReviewModel, filters: MatrixFilters, onChange: Change): Chip[] {
  const chips = several('viewports', model.viewports, filters, onChange);
  return sizes.map(
    ({ id, label, why }) =>
      chips.find((c) => c.key === id) ?? {
        key: id,
        label,
        why,
        pressed: filters.viewports.length === 0,
        onPick: () => undefined,
      },
  );
}

/** The design's contents, in their place and off: screenshots have what they were taken with. */
function Content() {
  const { design } = useSides();
  if (!design) return null;
  const why = 'Content is of the design alone';
  const chips = design.file.profiles.map(({ id, label }) => ({
    key: id,
    label,
    why,
    pressed: false,
    onPick: () => undefined,
  }));
  return <ChipGroup legend="Content" chips={chips} />;
}

/** Escape anywhere in the panel, the search field included, goes back to the grid. */
function useEscape() {
  const panel = useRef<HTMLElement>(null);
  useEffect(() => {
    const el = panel.current;
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      event.stopPropagation();
      document.querySelector<HTMLElement>('.mx-grid [tabindex="0"]')?.focus();
    };
    el?.addEventListener('keydown', onKey);
    return () => el?.removeEventListener('keydown', onKey);
  }, []);
  return panel;
}

interface PanelProps {
  model: ReviewModel;
  filters: MatrixFilters;
  counts: FilterCounts;
  onChange: Change;
  searchRef: RefObject<HTMLInputElement | null>;
  /** Revision comparison's Changed since, after Screens. */
  revisions?: ReactNode;
}

export function FilterPanel(props: PanelProps) {
  const { model, filters, counts, onChange, searchRef } = props;
  const panel = useEscape();
  const sizes = useSizes(model.viewports);
  const sections = [...new Set(model.cases.map((c) => c.section))].map((id) => ({ id, label: id }));
  return (
    <MatrixPanel
      panelRef={panel}
      search={{ value: filters.q, onChange: (q) => onChange({ ...filters, q }), ref: searchRef }}
      problems={problemsOnly(filters)}
      onProblems={(problems) =>
        onChange(problems ? { ...filters, show: 'problems' } : { ...filters, show: 'all', problems: [] })
      }
      kinds={<Kinds {...{ model, filters, counts, onChange }} />}
      review={reviewChips(filters, onChange)}
      theme={several('skins', model.skins, filters, onChange)}
      size={sizeChips(sizes, model, filters, onChange)}
      screens={several('sections', sections, filters, onChange)}
    >
      <Content />
      {props.revisions}
    </MatrixPanel>
  );
}
