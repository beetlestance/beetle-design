/* The Matrix's filter panel, the same on both sides: search, which states, the review status, then
   the themes, sizes and screens shown, and what one side alone filters by. Styles:
   styles/matrix.css. */
import { cutTip, tip } from '../../components/HoverLabel.js';
import { useId, type ReactNode, type RefObject } from 'react';

export interface Chip {
  key: string;
  label: string;
  pressed: boolean;
  onPick: () => void;
  /** Why it cannot be chosen: off, but still in the tab order so the reason can be read. */
  why?: string | undefined;
  /** How many it would show, where that is told. */
  count?: number;
}

export function ChipGroup({ legend, chips }: { legend: string; chips: Chip[] }) {
  return (
    <fieldset className="mx-pgroup">
      <legend>{legend}</legend>
      <div className="chips">
        {chips.map((c) => (
          <button
            key={c.key}
            type="button"
            className="chip"
            aria-pressed={c.pressed}
            aria-disabled={c.why === undefined ? undefined : true}
            {...(c.why === undefined ? cutTip(c.label) : tip(c.why))}
            onClick={() => c.why === undefined && c.onPick()}
          >
            {c.label}
            {c.count !== undefined && ' '}
            {c.count !== undefined && <span className="mx-chip-count">{c.count.toLocaleString()}</span>}
          </button>
        ))}
      </div>
    </fieldset>
  );
}

/** One of a few, each named. */
export const oneOf = (choices: [key: string, label: string][], now: string, pick: (key: string) => void): Chip[] =>
  choices.map(([key, label]) => ({ key, label, pressed: key === now, onPick: () => pick(key) }));

export function MatrixPanel(props: {
  panelRef?: RefObject<HTMLElement | null>;
  search: { value: string; onChange: (value: string) => void; ref?: RefObject<HTMLInputElement | null> };
  /** Problems only, or every state. */
  problems: boolean;
  onProblems: (problems: boolean) => void;
  /** Under Show: the kinds of problem, where there are kinds. */
  kinds?: ReactNode;
  review: Chip[];
  theme: Chip[];
  size: Chip[];
  screens: Chip[];
  /** After Screens. */
  children?: ReactNode;
}) {
  const { search, problems, onProblems } = props;
  const id = useId();
  return (
    <section id="matrix-filters" className="mx-panel" aria-label="Filters" ref={props.panelRef}>
      <div className="mx-pgroup">
        <label className="mx-ptitle" htmlFor={id}>
          Search <span className="sr-only">states</span>
        </label>
        <input
          id={id}
          ref={search.ref}
          type="search"
          className="mx-search"
          placeholder="Screen or state"
          value={search.value}
          maxLength={200}
          onChange={(event) => search.onChange(event.target.value)}
        />
      </div>
      <ChipGroup
        legend="Show"
        chips={[
          { key: 'all', label: 'All states', pressed: !problems, onPick: () => onProblems(false) },
          { key: 'problems', label: 'Problems only', pressed: problems, onPick: () => onProblems(true) },
        ]}
      />
      {props.kinds}
      <ChipGroup legend="Review" chips={props.review} />
      <ChipGroup legend="Theme" chips={props.theme} />
      <ChipGroup legend="Size" chips={props.size} />
      <ChipGroup legend="Screens" chips={props.screens} />
      {props.children}
    </section>
  );
}
