/* Where a state stands, over its comments, the same on both sides: a mark in the status colour,
   then the words. Styles: styles/comments.css. */
import type { ReactNode } from 'react';
import type { Status } from '../features/review/reviewState.js';

export function StandingLine({ status, children }: { status: Status; children: ReactNode }) {
  return (
    <p className={`cm-decision is-${status}`}>
      <span className="cm-dot" aria-hidden="true" />
      <span>{children}</span>
    </p>
  );
}
