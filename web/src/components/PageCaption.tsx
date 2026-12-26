/* The line above a page under review, the same over a live design and over its screenshot: what it
   is at the left, what it comes from at the right. Styles: styles/design.css. */
import type { ReactNode } from 'react';

/** "Desktop 1280"; a label that says its width already stands alone. */
export const sizeSaid = (label: string, width: number) => (label.endsWith('px') ? label : `${label} ${width}`);

export function PageCaption(props: { what: string; note?: ReactNode; from: ReactNode; isNew?: boolean }) {
  const { what, note, from, isNew } = props;
  return (
    <figcaption>
      <span className="dz-cap">{what}</span>
      {note}
      <span className={isNew ? 'dz-live is-new' : 'dz-live'} role="status">
        {from}
      </span>
    </figcaption>
  );
}
