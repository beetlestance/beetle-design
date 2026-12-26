/* Previous, the place among the states, next: the foot of the side panel, on every view that walks
   the states one by one. Styles: styles/tree.css. */
import { tip } from './HoverLabel.js';
import { Icon } from './Icon.js';

export interface Steps {
  /** The place on view; below zero when what is on view is not one of them, and only how many
      there are is said. */
  at: number;
  total: number;
  /** The names of the states before and after; without one that way is off. */
  previous?: string | undefined;
  next?: string | undefined;
  onStep: (by: 1 | -1) => void;
}

function Step({ way, to, onStep }: { way: 'Previous' | 'Next'; to: string | undefined; onStep: Steps['onStep'] }) {
  const next = way === 'Next';
  const key = next ? 'j or →' : 'k or ←';
  return (
    <button
      type="button"
      className="icon-btn"
      aria-label={`${way} state`}
      // The hover label's hint cannot hold brackets, so they are dropped from the name.
      {...tip(to ? `${way}: ${to.replace(/[()]/g, '')} (${key})` : `${way} state (${key})`)}
      disabled={to === undefined}
      onClick={() => onStep(next ? 1 : -1)}
    >
      <Icon name={next ? 'next' : 'prev'} />
    </button>
  );
}

export function StateSteps({ at, total, previous, next, onStep }: Steps) {
  return (
    <div className="st-steps">
      <Step way="Previous" to={previous} onStep={onStep} />
      <span className="pos">
        {at < 0 ? (
          `${total} ${total === 1 ? 'state' : 'states'}`
        ) : (
          <>
            <span className="sr-only">State </span>
            {at + 1} / {total}
          </>
        )}
      </span>
      <Step way="Next" to={next} onStep={onStep} />
    </div>
  );
}
