import { useRef, type ReactNode } from 'react';
import { tip } from '../../components/HoverLabel.js';
import { Icon } from '../../components/Icon.js';
import { CaseQueue, type QueueProps } from './CaseQueue.js';

/** The queue is in the chosen order (comment groups included once the review has loaded). */
interface LoopProps extends QueueProps {
  listOpen: boolean;
  onList: (open: boolean) => void;
  onGo: (delta: number) => void;
  onPick: (id: string) => void;
  /** Comments, before previous; Request changes and Approve, after next. */
  before?: ReactNode;
  after?: ReactNode;
}

/** The review loop at the top right, in the order the work happens: comments, previous, the
    position (which opens All cases), next, then the decision buttons, with a thin rule between
    the three groups as in the reference. */
export function ReviewLoop(props: LoopProps) {
  const { queue, current, listOpen, onList, onGo, onPick, before, after } = props;
  const position = useRef<HTMLButtonElement>(null);
  const index = queue.findIndex((e) => e.item.id === current);
  const total = queue.length;
  // A removed capture's case may not be in the revision under review.
  const at = index < 0 ? '–' : index + 1;
  const close = () => {
    onList(false);
    position.current?.focus();
  };
  return (
    <>
      <nav className="rv-loop" aria-label="Cases" data-part="loop">
        {before}
        {before && <span className="vsep" aria-hidden="true" />}
        <button
          type="button"
          className="icon-btn"
          aria-label="Previous case"
          {...tip('Previous case (k or ←)')}
          disabled={index <= 0}
          onClick={() => onGo(-1)}
        >
          <Icon name="prev" />
        </button>
        <button
          ref={position}
          type="button"
          className="pos"
          aria-expanded={listOpen}
          aria-label={`Case ${at} / ${total}, all cases`}
          {...tip('All cases (l)')}
          onClick={() => onList(!listOpen)}
        >
          {at} / {total}
        </button>
        <button
          type="button"
          className="icon-btn"
          aria-label="Next case"
          {...tip('Next case (j or →)')}
          disabled={index >= total - 1}
          onClick={() => onGo(1)}
        >
          <Icon name="next" />
        </button>
        {after && <span className="vsep" aria-hidden="true" />}
        {after}
      </nav>
      {listOpen && (
        <CaseQueue
          model={props.model}
          queue={queue}
          marksOf={props.marksOf}
          current={current}
          order={props.order}
          onOrder={props.onOrder}
          onClose={close}
          onPick={(id) => {
            onPick(id);
            close();
          }}
        />
      )}
    </>
  );
}
