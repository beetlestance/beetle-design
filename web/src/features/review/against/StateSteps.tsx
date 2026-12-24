/* Previous and next in Compare with design, through the states that have both a design and a
   screenshot, in the design's order; then an Admin's "⋯" and Stop comparing. */
import type { ReactNode } from 'react';
import { tip } from '../../../components/HoverLabel.js';
import { Icon } from '../../../components/Icon.js';
import { ShortLabel } from '../../../components/ShortLabel.js';
import type { Unit } from '../../sides/pairing.js';
import type { CaseSide } from '../CaseSide.js';
import type { ReviewModel } from '../model.js';
import { useCaseNews } from '../ReviewLoop.js';

/** Where the state on view stands among those to compare, and its neighbours there. From a state
    that cannot be compared, they are the nearest before and after it. */
export function stepsOf(model: ReviewModel, { groups, key }: CaseSide) {
  const units = groups?.flatMap((g) => g.units) ?? [];
  const both = (u: Unit) => u.ref !== undefined && u.item !== undefined && model.shotsOf(u.item.id).length > 0;
  const list = units.filter(both);
  const here = units.findIndex((u) => u.key === key);
  const index = list.findIndex((u) => u.key === key);
  const previous = index < 0 ? units.slice(0, Math.max(0, here)).findLast(both) : list[index - 1];
  const next = index < 0 ? units.slice(here + 1).find(both) : list[index + 1];
  return { previous, next, index, total: list.length, current: units[here] };
}

type Steps = ReturnType<typeof stepsOf>;

function sentence({ index, total, current }: Steps): string {
  if (!current) return '';
  if (index >= 0) return `State ${index + 1} of ${total}: ${current.name}`;
  return `${current.name}: ${current.item ? 'not in the design' : 'not implemented'}`;
}

export function StateSteps(props: { steps: Steps; side: CaseSide; onStop: () => void; more: ReactNode }) {
  const { steps, side, onStop, more } = props;
  const { previous, next, index, total } = steps;
  const news = useCaseNews(side.key ?? '', sentence(steps));
  const at = index < 0 ? '–' : index + 1;
  return (
    <nav className="rv-loop sd-steps" aria-label="Compared states">
      <button
        type="button"
        className="icon-btn"
        aria-label="Previous state"
        {...tip('Previous state (k or ←)')}
        disabled={!previous}
        onClick={() => previous && side.open(previous)}
      >
        <Icon name="prev" />
        <ShortLabel text="Previous" />
      </button>
      <span className="pos">
        <span className="sr-only">State </span>
        {at} / {total}
      </span>
      <button
        type="button"
        className="icon-btn"
        aria-label="Next state"
        {...tip('Next state (j or →)')}
        disabled={!next}
        onClick={() => next && side.open(next)}
      >
        <Icon name="next" />
        <ShortLabel text="Next" />
      </button>
      <span className="vsep" aria-hidden="true" />
      {more}
      <button type="button" className="btn ghost" onClick={onStop}>
        Stop comparing
      </button>
      <p role="status" className="sr-only">
        {news}
      </p>
    </nav>
  );
}
