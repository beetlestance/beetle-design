/* Previous, the place among the states, next: the foot of the side panel, on every view that walks
   the states one by one. Styles: styles/tree.css. */
import { tip } from './HoverLabel.js';
import { Icon } from './Icon.js';

export interface Steps {
  /** The place on view; below zero when what is on view is not one of them, and only how many
      there are is said. */
  at: number;
  total: number;
  /** The filter leaves only some of the states to walk. */
  narrowed?: boolean | undefined;
  /** The names of the states before and after; without one that way is off. */
  previous?: string | undefined;
  next?: string | undefined;
  onStep: (by: 1 | -1) => void;
  /** What is walked through; states, unless said. */
  noun?: 'state' | 'component' | 'page' | undefined;
}

function Step(props: { way: 'Previous' | 'Next'; to: string | undefined; onStep: Steps['onStep']; noun: string }) {
  const { way, to, onStep, noun } = props;
  const next = way === 'Next';
  const key = next ? 'j or →' : 'k or ←';
  return (
    <button
      type="button"
      className="icon-btn"
      aria-label={`${way} ${noun}`}
      // The hover label's hint cannot hold brackets, so they are dropped from the name.
      {...tip(to ? `${way}: ${to.replace(/[()]/g, '')} (${key})` : `${way} ${noun} (${key})`)}
      disabled={to === undefined}
      onClick={() => onStep(next ? 1 : -1)}
    >
      <Icon name={next ? 'next' : 'prev'} />
    </button>
  );
}

export function StateSteps({ at, total, narrowed, previous, next, onStep, noun = 'state' }: Steps) {
  const among = narrowed ? 'in this list' : noun === 'state' ? 'over every screen' : 'in all';
  return (
    <div className="st-steps">
      <Step way="Previous" to={previous} onStep={onStep} noun={noun} />
      <span
        className="pos"
        {...(at < 0 ? {} : tip(`${at + 1} of ${total} ${total === 1 ? noun : `${noun}s`} ${among}`))}
      >
        {total === 0 ? (
          '0'
        ) : at < 0 ? (
          `${total} ${total === 1 ? noun : `${noun}s`}`
        ) : (
          <>
            <span className="sr-only">{`${noun.charAt(0).toUpperCase()}${noun.slice(1)} `}</span>
            {at + 1} / {total}
          </>
        )}
      </span>
      <Step way="Next" to={next} onStep={onStep} noun={noun} />
    </div>
  );
}
