import { useEffect, useId, useRef, type ReactNode, type RefObject } from 'react';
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

function Chip(props: { pressed: boolean; onClick: () => void; children: ReactNode; count?: number }) {
  const { pressed, onClick, children, count } = props;
  return (
    <button type="button" className="chip" aria-pressed={pressed} onClick={onClick}>
      {children}
      {count !== undefined && ' '}
      {count !== undefined && <span className="mx-chip-count">{count.toLocaleString()}</span>}
    </button>
  );
}

function Group({ legend, children }: { legend: string; children: ReactNode }) {
  return (
    <fieldset className="mx-pgroup">
      <legend>{legend}</legend>
      <div className="chips">{children}</div>
    </fieldset>
  );
}

/** All cases or problems only; problems only shows the kinds of problem, each with how many
    cases it would show. None chosen is any problem the case list names. */
function ShowGroup(props: { model: ReviewModel; filters: MatrixFilters; counts: FilterCounts; onChange: Change }) {
  const { model, filters, counts, onChange } = props;
  const problems = problemsOnly(filters);
  const kinds = PROBLEMS.filter((p) => filters.problems.includes(p) || kindInBundle(model, p));
  const toggle = (p: (typeof PROBLEMS)[number]) =>
    onChange({
      ...filters,
      show: 'problems',
      problems: filters.problems.includes(p) ? filters.problems.filter((v) => v !== p) : [...filters.problems, p],
    });
  return (
    <>
      <Group legend="Show">
        <Chip pressed={!problems} onClick={() => onChange({ ...filters, show: 'all', problems: [] })}>
          All cases
        </Chip>
        <Chip pressed={problems} onClick={() => onChange({ ...filters, show: 'problems' })}>
          Problems only
        </Chip>
      </Group>
      {problems && (
        <Group legend="Problems">
          {kinds.map((p) => (
            <Chip
              key={p}
              pressed={filters.problems.includes(p)}
              count={counts.problems.get(p) ?? 0}
              onClick={() => toggle(p)}
            >
              {FILTER_LABEL[p]}
            </Chip>
          ))}
        </Group>
      )}
    </>
  );
}

/** One review state, or Any. */
function ReviewGroup({ filters, onChange }: { filters: MatrixFilters; onChange: Change }) {
  const chosen = filters.reviews;
  return (
    <Group legend="Review">
      <Chip pressed={chosen.length === 0} onClick={() => onChange({ ...filters, reviews: [] })}>
        Any
      </Chip>
      {REVIEWS.map((r) => (
        <Chip key={r} pressed={chosen.includes(r)} onClick={() => onChange({ ...filters, reviews: [r] })}>
          {FILTER_LABEL[r]}
        </Chip>
      ))}
    </Group>
  );
}

/** Skins or viewports: toggles, all on by default. */
function ColumnGroup(props: {
  legend: string;
  group: 'skins' | 'viewports';
  options: { id: string; label: string }[];
  filters: MatrixFilters;
  onChange: Change;
}) {
  const { legend, group, options, filters, onChange } = props;
  const chosen = filters[group];
  const ids = options.map((o) => o.id);
  return (
    <Group legend={legend}>
      {options.map((o) => (
        <Chip
          key={o.id}
          pressed={chosen.length === 0 || chosen.includes(o.id)}
          onClick={() => onChange({ ...filters, [group]: toggleOn(ids, chosen, o.id) })}
        >
          {o.label}
        </Chip>
      ))}
    </Group>
  );
}

export interface SectionCount {
  section: string;
  count: number;
}

/** The sections shown, with their cases; one jumps the grid to its heading. */
function Sections(props: { sections: SectionCount[]; onJump: (section: string) => void; title: string }) {
  const { sections, onJump } = props;
  const title = useId();
  return (
    <nav className="mx-pgroup" aria-labelledby={title}>
      <h2 id={title} className="mx-ptitle">
        {props.title}
      </h2>
      <ul className="mx-sections">
        {sections.map((s) => (
          <li key={s.section}>
            <button type="button" className="mx-jump" onClick={() => onJump(s.section)}>
              <span>{s.section}</span> <span className="mx-chip-count">{s.count.toLocaleString()}</span>
            </button>
          </li>
        ))}
      </ul>
    </nav>
  );
}

/** Escape anywhere in the panel, the search field included, closes it. */
function useEscape(onClose: () => void) {
  const panel = useRef<HTMLElement>(null);
  useEffect(() => {
    const el = panel.current;
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      event.stopPropagation();
      onClose();
    };
    el?.addEventListener('keydown', onKey);
    return () => el?.removeEventListener('keydown', onKey);
  }, [onClose]);
  return panel;
}

interface PanelProps {
  model: ReviewModel;
  open: boolean;
  filters: MatrixFilters;
  counts: FilterCounts;
  sections: SectionCount[];
  onChange: Change;
  onClose: () => void;
  onJump: (section: string) => void;
  searchRef: RefObject<HTMLInputElement | null>;
  /** Revision comparison's Changed since, after Show. */
  revisions?: ReactNode;
}

/** The filter panel on the left (design reference, Matrix): search, show, review, skins,
    viewports, then the sections shown. Always open on a wide window; on a narrow one it is an
    overlay that Escape closes. */
export function FilterPanel(props: PanelProps) {
  const { model, open, filters, counts, sections, onChange, onClose, onJump, searchRef } = props;
  const panel = useEscape(onClose);
  const search = useId();
  const shared = { filters, onChange };
  return (
    <section id="matrix-filters" className="mx-panel" aria-label="Filters" ref={panel} hidden={!open}>
      <div className="mx-pgroup">
        <label className="mx-ptitle" htmlFor={search}>
          Search <span className="sr-only">cases</span>
        </label>
        <input
          id={search}
          ref={searchRef}
          type="search"
          className="mx-search"
          placeholder={model.caseList ? 'Case, note or board' : 'Case or spec file'}
          value={filters.q}
          maxLength={200}
          onChange={(event) => onChange({ ...filters, q: event.target.value })}
        />
      </div>
      <ShowGroup model={model} counts={counts} {...shared} />
      {props.revisions}
      <ReviewGroup {...shared} />
      <ColumnGroup legend="Skins" group="skins" options={model.skins} {...shared} />
      <ColumnGroup legend="Viewports" group="viewports" options={model.viewports} {...shared} />
      <Sections sections={sections} onJump={onJump} title={model.caseList ? 'Sections' : 'Spec files'} />
    </section>
  );
}
