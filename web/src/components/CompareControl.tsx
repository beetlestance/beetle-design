/* Compare, one control that grows as a record button does. Off, its icon alone. While comparing,
   the same icon stays in its place, filled, and the ways of comparing open to its right in one
   track; pressing it again stops. Styles: styles/review.css. */
import type { ReactNode } from 'react';

export function CompareControl({ on, button, ways }: { on: boolean; button: ReactNode; ways?: ReactNode }) {
  return (
    // The wrapper stays when off, so that the button keeps focus as the group opens and closes.
    <div className={on ? 'cmpbar is-on' : 'cmpbar'}>
      {button}
      {on && ways && (
        <>
          <span className="cmp-line" aria-hidden="true" />
          {ways}
        </>
      )}
    </div>
  );
}
