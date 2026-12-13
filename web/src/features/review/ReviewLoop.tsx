import { useRef, type ReactNode } from 'react';
import { CaseQueue, type Marks } from './CaseQueue.js';
import type { QueueEntry, ReviewModel } from './model.js';

interface LoopProps {
  model: ReviewModel;
  /** The queue in review order (comment groups included once the review has loaded). */
  queue: QueueEntry[];
  marksOf: Marks;
  current: string;
  listOpen: boolean;
  onList: (open: boolean) => void;
  onGo: (delta: number) => void;
  onPick: (id: string) => void;
  /** Comments, before previous; Request changes and Approve, after next. */
  before?: ReactNode;
  after?: ReactNode;
}

const Chevron = ({ d }: { d: string }) => (
  <svg viewBox="0 0 24 24" className="ico" aria-hidden="true">
    <path d={d} />
  </svg>
);

/** The review loop at the top right, in the order the work happens: comments, previous, the
    position (which opens All cases), next, then the decision buttons. */
export function ReviewLoop(props: LoopProps) {
  const { model, queue, marksOf, current, listOpen, onList, onGo, onPick, before, after } = props;
  const position = useRef<HTMLButtonElement>(null);
  const index = queue.findIndex((e) => e.item.id === current);
  const total = queue.length;
  const close = () => {
    onList(false);
    position.current?.focus();
  };
  return (
    <>
      <nav className="rv-loop" aria-label="Cases">
        {before}
        <button
          type="button"
          className="icon-btn"
          aria-label="Previous case"
          title="Previous case (k or ←)"
          disabled={index <= 0}
          onClick={() => onGo(-1)}
        >
          <Chevron d="M15 18l-6-6 6-6" />
        </button>
        <button
          ref={position}
          type="button"
          className="pos"
          aria-expanded={listOpen}
          aria-label={`Case ${index + 1} of ${total}, all cases`}
          title="All cases (l)"
          onClick={() => onList(!listOpen)}
        >
          {index + 1} of {total}
        </button>
        <button
          type="button"
          className="icon-btn"
          aria-label="Next case"
          title="Next case (j or →)"
          disabled={index >= total - 1}
          onClick={() => onGo(1)}
        >
          <Chevron d="M9 18l6-6-6-6" />
        </button>
        {after}
      </nav>
      {listOpen && (
        <CaseQueue
          model={model}
          queue={queue}
          marksOf={marksOf}
          current={current}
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
