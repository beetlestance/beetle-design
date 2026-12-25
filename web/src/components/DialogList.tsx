import type { ReactNode } from 'react';

interface Props {
  /** What the list is of. */
  label: string;
  className: string;
  children: ReactNode;
}

/** The one long list of a dialog: it scrolls in its own box while the rest of the dialog stays. */
export function DialogList({ label, className, children }: Props) {
  return (
    // A box that scrolls has to take focus, or a keyboard cannot reach what is below.
    // eslint-disable-next-line jsx-a11y-x/no-noninteractive-tabindex
    <ul className={`dialog-list ${className}`} aria-label={label} tabIndex={0}>
      {children}
    </ul>
  );
}
