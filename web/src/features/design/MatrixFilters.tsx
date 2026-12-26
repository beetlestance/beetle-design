/* The design's side of the Matrix's filter panel: as the implementation's, then the content. */
import { ChipGroup, MatrixPanel, oneOf, type Chip } from '../sides/MatrixPanel.js';
import { useSizes } from '../sides/sizes.js';
import type { Design } from './model.js';
import { byWidth } from './matrixSize.js';
import { chosen, wantedOf, type Filter } from './matrixFilter.js';
import { STANDING_WORDS, type Standing } from './standing.js';
import type { Change } from './view.js';

const REVIEW: Standing[] = ['undecided', 'approved', 'changes', 'fixed'];

interface Props {
  design: Design;
  params: URLSearchParams;
  profile: string;
  onChange: (change: Change) => void;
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

export function MatrixFilters(props: Props) {
  const { design, params, profile, onChange } = props;
  const wanted = wantedOf(params);
  const sizes = useSizes(design.file.viewports);
  const chips = several(props, 'vps', byWidth(design.file.viewports));
  return (
    <MatrixPanel
      search={{ value: wanted.search, onChange: (find) => onChange({ find: find || undefined }) }}
      problems={wanted.problems}
      onProblems={(problems) => onChange({ only: problems ? 'problems' : undefined })}
      review={oneOf(
        [['any', 'Any'], ...REVIEW.map((s): [string, string] => [s, STANDING_WORDS[s]])],
        wanted.review ?? 'any',
        (key) => onChange({ stands: key === 'any' ? undefined : key }),
      )}
      theme={several(props, 'skins', design.file.skins)}
      size={sizes.map(
        ({ id, label, why }) =>
          chips.find((c) => c.key === id) ?? { key: id, label, why, pressed: false, onPick: () => undefined },
      )}
      screens={several(
        props,
        'screens',
        design.screens.map((s) => ({ id: s.id, label: s.title })),
      )}
    >
      <ChipGroup
        legend="Content"
        chips={oneOf(
          design.file.profiles.map((p): [string, string] => [p.id, p.label]),
          profile,
          (key) => onChange({ profile: key }),
        )}
      />
    </MatrixPanel>
  );
}
