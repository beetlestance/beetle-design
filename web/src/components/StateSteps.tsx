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
  /** The keys of the states after and before, for what is loaded ahead of a step. */
  beside?: readonly (string | undefined)[] | undefined;
  onStep: (by: 1 | -1) => void;
  /** What is walked through; states, unless said. */
  noun?: 'state' | 'component' | 'page' | 'place' | 'flow' | 'interaction' | undefined;
  /** The arrows alone: there is nothing on view to count from. */
  bare?: boolean | undefined;
  /** `j` and `k` do something else here, so the labels do not name them. */
  keyless?: boolean | undefined;
}

type StepProps = Pick<Steps, 'onStep' | 'keyless'> & { way: 'Previous' | 'Next'; to: string | undefined; noun: string };

function Step({ way, to, onStep, noun, keyless }: StepProps) {
  const next = way === 'Next';
  const key = keyless ? '' : next ? ' (j or →)' : ' (k or ←)';
  return (
    <button
      type="button"
      className="icon-btn"
      aria-label={`${way} ${noun}`}
      // The hover label's hint cannot hold brackets, so they are dropped from the name.
      {...tip(to ? `${way}: ${to.replace(/[()]/g, '')}${key}` : `${way} ${noun}${key}`)}
      disabled={to === undefined}
      onClick={() => onStep(next ? 1 : -1)}
    >
      <Icon name={next ? 'next' : 'prev'} />
    </button>
  );
}

/** "3 / 7", with what is walked through said for those who cannot see it. */
function Position({ at, total, narrowed, noun = 'state' }: Steps) {
  const among = narrowed ? 'in this list' : noun === 'state' ? 'over every screen' : 'in all';
  const words = total === 1 ? noun : `${noun}s`;
  const said = total === 0 ? '0' : at < 0 ? `${total} ${words}` : undefined;
  return (
    <span className="pos" {...(at < 0 ? {} : tip(`${at + 1} of ${total} ${words} ${among}`))}>
      {said ?? (
        <>
          <span className="sr-only">{`${noun.charAt(0).toUpperCase()}${noun.slice(1)} `}</span>
          {at + 1} / {total}
        </>
      )}
    </span>
  );
}

export function StateSteps(props: Steps) {
  const { previous, next, onStep, noun = 'state', keyless, bare } = props;
  return (
    <div className="st-steps">
      <Step way="Previous" to={previous} {...{ onStep, noun, keyless }} />
      {!bare && <Position {...props} />}
      <Step way="Next" to={next} {...{ onStep, noun, keyless }} />
    </div>
  );
}
