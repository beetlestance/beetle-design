import { useRef } from 'react';
import { CaseQueue } from './CaseQueue.js';
import type { ReviewModel } from './model.js';

interface LoopProps {
  model: ReviewModel;
  current: string;
  listOpen: boolean;
  onList: (open: boolean) => void;
  onGo: (delta: number) => void;
  onPick: (id: string) => void;
}

const Chevron = ({ d }: { d: string }) => (
  <svg viewBox="0 0 24 24" className="ico" aria-hidden="true">
    <path d={d} />
  </svg>
);

/** The review loop at the top right: previous, the position (which opens All cases), next.
    Comments and decisions join with the review file. */
export function ReviewLoop({ model, current, listOpen, onList, onGo, onPick }: LoopProps) {
  const position = useRef<HTMLButtonElement>(null);
  const index = model.queue.findIndex((e) => e.item.id === current);
  const total = model.queue.length;
  const close = () => {
    onList(false);
    position.current?.focus();
  };
  return (
    <>
      <nav className="rv-loop" aria-label="Cases">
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
          {index + 1} / {total}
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
      </nav>
      {listOpen && (
        <CaseQueue
          model={model}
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
