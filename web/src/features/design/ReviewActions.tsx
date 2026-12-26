/* At the top right of a design's Review: comments and findings, and what a direction may do. */
import type { ReactNode } from 'react';
import { tip } from '../../components/HoverLabel.js';
import { Icon } from '../../components/Icon.js';
import type { CheckedHere } from './useChecks.js';
import { isUnfixed } from './places.js';
import type { Reviewing } from './useReviewing.js';

function Talk({ reviewing }: { reviewing: Reviewing }) {
  const open = [...reviewing.mine, ...reviewing.earlier].filter((p) => isUnfixed(p.comment)).length;
  return (
    <button
      type="button"
      className={`icon-btn talk is-comments${reviewing.panel === 'gone' ? ' is-lit' : ''}`}
      aria-label={`Comments, ${open} open`}
      aria-expanded={reviewing.panel === 'comments'}
      {...tip('Comments (t)')}
      onClick={() => reviewing.setPanel(reviewing.panel === 'comments' ? 'none' : 'comments')}
    >
      <Icon name="comment" />
      {open > 0 && (
        <span className="count-dot" aria-hidden="true">
          {open}
        </span>
      )}
    </button>
  );
}

function Checks({ reviewing, checked, broke }: { reviewing: Reviewing; checked: CheckedHere; broke: number }) {
  const { result, findings } = checked;
  const n = findings.length + broke;
  const said = !result ? 'checking' : result.reason === null ? `${n} found` : 'not checked';
  return (
    <button
      type="button"
      className="icon-btn talk"
      aria-label={`Findings, ${said}`}
      aria-expanded={reviewing.panel === 'checks'}
      {...tip('Findings (h)')}
      onClick={() => reviewing.setPanel(reviewing.panel === 'checks' ? 'none' : 'checks')}
    >
      <Icon name="checks" />
      {n > 0 && (
        <span className="count-dot" aria-hidden="true">
          {n}
        </span>
      )}
    </button>
  );
}

export function ReviewActions(props: {
  reviewing: Reviewing;
  checked: CheckedHere;
  /** Break UI's findings on the screen. */
  broke: number;
  /** What a direction may do. */
  actions?: ReactNode;
}) {
  const { reviewing, checked, broke, actions } = props;
  return (
    <nav className="rv-loop" aria-label="Review">
      <Talk reviewing={reviewing} />
      <Checks reviewing={reviewing} checked={checked} broke={broke} />
      {actions}
    </nav>
  );
}
