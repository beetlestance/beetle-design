import { useEffect, useRef, useState, type ReactNode } from 'react';
import { tip } from '../../components/HoverLabel.js';
import { Icon } from '../../components/Icon.js';
import { ShortLabel } from '../../components/ShortLabel.js';
import type { Unit } from '../sides/pairing.js';

interface LoopProps {
  /** Every state in the side panel's order, and the one on view. */
  units: Unit[];
  current: string;
  onPick: (unit: Unit) => void;
  /** Comments and findings, before previous; Approve, after next. */
  before?: ReactNode;
  after?: ReactNode;
}

/** What the case announcement says when another case opens: its place and title. */
export function caseNews(position: number, total: number, title: string): string {
  return `State ${position} of ${total}: ${title}`;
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

function Step({ to, way, onPick }: { to: Unit | undefined; way: 'Previous' | 'Next'; onPick: LoopProps['onPick'] }) {
  const next = way === 'Next';
  const key = next ? 'j or →' : 'k or ←';
  return (
    <button
      type="button"
      className="icon-btn"
      aria-label={`${way} state`}
      // The hover label's hint cannot hold brackets, so they are dropped from the name.
      {...tip(to ? `${way}: ${to.name.replace(/[()]/g, '')} (${key})` : `${way} state (${key})`)}
      disabled={!to}
      onClick={() => to && onPick(to)}
    >
      <Icon name={next ? 'next' : 'prev'} />
      <ShortLabel text={way} />
    </button>
  );
}

/** The review loop at the top right, in the order the work happens: comments and findings, previous,
    the position, next, then the decision buttons, with a thin rule between the three groups. */
export function ReviewLoop(props: LoopProps) {
  const { units, current, onPick, before, after } = props;
  const index = units.findIndex((u) => u.key === current);
  const total = units.length;
  // A removed capture's case may not be in the revision under review.
  const at = index < 0 ? '–' : index + 1;
  const title = units[index]?.name;
  const news = useCaseNews(current, title ? caseNews(index + 1, total, title) : '');
  return (
    <nav className="rv-loop" aria-label="Cases" data-part="loop">
      {before}
      {before && <span className="vsep" aria-hidden="true" />}
      <Step way="Previous" to={index > 0 ? units[index - 1] : undefined} onPick={onPick} />
      <span className="pos">
        <span className="sr-only">State </span>
        {at} / {total}
      </span>
      <Step way="Next" to={index < 0 ? undefined : units[index + 1]} onPick={onPick} />
      {after && <span className="vsep" aria-hidden="true" />}
      {after}
      <p role="status" className="sr-only">
        {news}
      </p>
    </nav>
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
      <button type="button" className="icon-btn" aria-label="Previous state" disabled>
        <Icon name="prev" />
      </button>
      <span className="pos">{total === undefined ? '–' : `– / ${total}`}</span>
      <button type="button" className="icon-btn" aria-label="Next state" disabled>
        <Icon name="next" />
      </button>
      <span className="vsep" aria-hidden="true" />
      <button type="button" className="icon-btn decide is-approve" aria-label="Approve" disabled>
        <Icon name="approve" />
      </button>
    </nav>
  );
}
