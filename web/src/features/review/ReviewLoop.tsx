import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Icon } from '../../components/Icon.js';
import type { Unit } from '../sides/pairing.js';

interface LoopProps {
  /** Every state in the side panel's order, and the one on view. */
  units: Unit[];
  current: string;
  /** Comments and findings. */
  children: ReactNode;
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

/** At the top right: comments and findings. It also says where the previous and next arrows, a key
    or a decision went, which the side panel's foot shows. */
export function ReviewLoop(props: LoopProps) {
  const { units, current, children } = props;
  const index = units.findIndex((u) => u.key === current);
  const title = units[index]?.name;
  const news = useCaseNews(current, title ? caseNews(index + 1, units.length, title) : '');
  return (
    <nav className="rv-loop" aria-label="Cases" data-part="loop">
      {children}
      <p role="status" className="sr-only">
        {news}
      </p>
    </nav>
  );
}

/** The loop while no case is open (the revision loading, a case not in it): shown, dimmed and
    inert. */
export function IdleLoop() {
  return (
    <nav className="rv-loop is-idle" aria-label="Cases" data-part="loop" inert>
      <button type="button" className="icon-btn talk" aria-label="Comments" disabled>
        <Icon name="comment" />
      </button>
    </nav>
  );
}
