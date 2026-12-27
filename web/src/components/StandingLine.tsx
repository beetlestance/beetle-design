/* Where a state stands, over its comments, the same on both sides: a mark in the status colour,
   then the words. Styles: styles/comments.css. */
import type { ReactNode } from 'react';
import type { Status } from '../features/review/reviewState.js';
import { counted, standingSaid } from './words.js';

export function StandingLine(props: {
  status: Status;
  /** It says why no decision is taken here. */
  closed?: boolean;
  children: ReactNode;
}) {
  const { status, closed, children } = props;
  return (
    <p className={`cm-decision is-${status}${closed ? ' is-closed' : ''}`}>
      <span className="cm-dot" aria-hidden="true" />
      <span>{children}</span>
    </p>
  );
}

/** The words of a line that is not approved. Where comments are asked for and counted, the dot says
    that changes are requested, and only a screen reader is told in words. */
export function Standing({ status, n }: { status: Exclude<Status, 'approved'>; n: number }) {
  if (status !== 'changes' || n === 0) return standingSaid(status, n);
  return (
    <>
      <span className="sr-only">Changes requested: </span>
      {counted(n, 'open')}
    </>
  );
}
