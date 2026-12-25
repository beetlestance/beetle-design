/* The Matrix's side panel: search, which states, the review status, the content, then the skins,
   viewports and screens shown. */
import type { Design } from './model.js';
import { byWidth } from './matrixSize.js';
import { chosen, wantedOf, type Filter } from './matrixFilter.js';
import { STANDING_WORDS, type Standing } from './standing.js';
import { useSheet } from './useSheet.js';
import type { Change } from './view.js';

const REVIEW: Standing[] = ['undecided', 'approved', 'changes', 'fixed'];

interface Chip {
  key: string;
  label: string;
  pressed: boolean;
  onPick: () => void;
}

function Group({ title, chips }: { title: string; chips: Chip[] }) {
  return (
    <div role="group" aria-label={title}>
      <h2>{title}</h2>
      <div className="dz-chips">
        {chips.map((c) => (
          <button key={c.key} type="button" className="dz-chip" aria-pressed={c.pressed} onClick={c.onPick}>
            {c.label}
          </button>
        ))}
      </div>
    </div>
  );
}

interface Props {
  design: Design;
  params: URLSearchParams;
  profile: string;
  onChange: (change: Change) => void;
  open: boolean;
  onClose: () => void;
}

/** The chips that choose several of the design's screens, skins or viewports. */
function several(props: Props, key: Filter, all: { id: string; label: string }[]): Chip[] {
  const now = chosen(props.params, key, all);
  return all.map(({ id, label }) => ({
    key: id,
    label,
    pressed: now.includes(id),
    onPick: () => {
      const next = now.includes(id) ? now.filter((x) => x !== id) : [...now, id];
      if (next.length === 0) return;
      const kept = all.map((x) => x.id).filter((x) => next.includes(x));
      props.onChange({ [key]: kept.join(',') });
    },
  }));
}

/** One of a few, each named. */
const one = (choices: [key: string, label: string][], now: string, pick: (key: string) => void): Chip[] =>
  choices.map(([key, label]) => ({ key, label, pressed: key === now, onPick: () => pick(key) }));

export function MatrixFilters(props: Props) {
  const { design, params, profile, onChange, open, onClose } = props;
  const sheet = useSheet(open, onClose);
  const wanted = wantedOf(params);
  return (
    <aside
      ref={sheet}
      className={open ? 'dz-rail dz-filters is-open' : 'dz-rail dz-filters'}
      aria-label="Matrix filters"
    >
      <div className="dz-rail-head dz-narrow">
        <span>Filters</span>
        <button type="button" className="btn ghost" onClick={onClose}>
          Close
        </button>
      </div>
      <label className="dz-search">
        <span>Search</span>
        <input
          type="search"
          className="vw-input"
          placeholder="Screen or state"
          value={wanted.search}
          onChange={(event) => onChange({ find: event.target.value || undefined })}
        />
      </label>
      <Group
        title="Show"
        chips={one(
          [
            ['all', 'All states'],
            ['problems', 'Problems only'],
          ],
          wanted.problems ? 'problems' : 'all',
          (key) => onChange({ only: key === 'all' ? undefined : key }),
        )}
      />
      <Group
        title="Review"
        chips={one(
          [['any', 'Any'], ...REVIEW.map((s): [string, string] => [s, STANDING_WORDS[s]])],
          wanted.review ?? 'any',
          (key) => onChange({ stands: key === 'any' ? undefined : key }),
        )}
      />
      <Group
        title="Content"
        chips={one(
          design.file.profiles.map((p): [string, string] => [p.id, p.label]),
          profile,
          (key) => onChange({ profile: key }),
        )}
      />
      <Group title="Skins" chips={several(props, 'skins', design.file.skins)} />
      <Group title="Viewports" chips={several(props, 'vps', byWidth(design.file.viewports))} />
      <Group
        title="Screens"
        chips={several(
          props,
          'screens',
          design.screens.map((s) => ({ id: s.id, label: s.title })),
        )}
      />
    </aside>
  );
}
