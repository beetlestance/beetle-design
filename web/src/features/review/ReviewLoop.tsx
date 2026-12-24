import { useEffect, useRef, useState, type ReactNode } from 'react';
import { tip } from '../../components/HoverLabel.js';
import { Icon } from '../../components/Icon.js';
import { ShortLabel } from '../../components/ShortLabel.js';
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

/** What the case announcement says when another case opens: its place and title. */
export function caseNews(position: number, total: number, title: string): string {
  return `Case ${position} of ${total}: ${title}`;
}

/** A polite announcement each time another case opens (not for the one the page opened on), so a
    screen reader hears where Next, Previous, a key or a decision went. */
export function useCaseNews(current: string, sentence: string): string {
  const [news, setNews] = useState('');
  const shown = useRef(current);
  useEffect(() => {
    if (shown.current === current) return;
    shown.current = current;
    setNews(sentence);
  }, [current, sentence]);
  return news;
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
  const title = queue[index]?.item.title;
  const news = useCaseNews(current, title ? caseNews(index + 1, total, title) : '');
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
          <ShortLabel text="Previous" />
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
          <ShortLabel text="Next" />
        </button>
        {after && <span className="vsep" aria-hidden="true" />}
        {after}
        <p role="status" className="sr-only">
          {news}
        </p>
      </nav>
      {listOpen && (
        <CaseQueue
          queue={queue}
          reviewOf={props.reviewOf}
          current={current}
          order={props.order}
          onOrder={props.onOrder}
          onExport={props.onExport}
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

/** The loop while no case is open (the revision loading, a case not in it): shown, dimmed and
    inert, as in the reference. `total` is the number of cases when it is known. */
export function IdleLoop({ total }: { total?: number | undefined }) {
  return (
    <nav className="rv-loop is-idle" aria-label="Cases" data-part="loop" inert>
      <button type="button" className="icon-btn talk" aria-label="Comments" disabled>
        <Icon name="comment" />
      </button>
      <span className="vsep" aria-hidden="true" />
      <button type="button" className="icon-btn" aria-label="Previous case" disabled>
        <Icon name="prev" />
      </button>
      <span className="pos">{total === undefined ? '–' : `– / ${total}`}</span>
      <button type="button" className="icon-btn" aria-label="Next case" disabled>
        <Icon name="next" />
      </button>
      <span className="vsep" aria-hidden="true" />
      <button type="button" className="icon-btn decide" aria-label="Request changes" disabled>
        <Icon name="changes" />
      </button>
      <button type="button" className="icon-btn decide is-approve" aria-label="Approve" disabled>
        <Icon name="approve" />
      </button>
    </nav>
  );
}
