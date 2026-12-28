/* What is said of an approval that no longer holds: the version it was made at, who approved and
   when behind its hover label, and on a line of its own what to do. Styles: styles/comments.css. */
import { useId } from 'react';
import { plainTip } from './HoverLabel.js';

export function EndedApproval(props: {
  /** The version it was approved at, "v25". */
  at: string;
  /** Who approved and when. */
  who: string;
  next: string;
}) {
  const { at, who, next } = props;
  const said = useId();
  return (
    <span className="ap-ended">
      {/* A button so that the keyboard reaches its label too; a press does nothing more. */}
      <button type="button" className="ap-ended-at" aria-describedby={said} {...plainTip(who)}>
        Approved at {at}
      </button>
      <span id={said} className="sr-only">
        {who}
      </span>
      <span className="ap-ended-next">{next}</span>
    </span>
  );
}
