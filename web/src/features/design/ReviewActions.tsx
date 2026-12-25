/* The review loop at the top right: comments, checks, the screen's states, then Approve, which only
   a named version takes. A direction has its own actions in their place. */
import type { ReactNode } from 'react';
import { tip } from '../../components/HoverLabel.js';
import { Icon } from '../../components/Icon.js';
import type { CheckedHere } from './useChecks.js';
import { isUnfixed } from './places.js';
import type { Reviewing } from './useReviewing.js';
import { ReadOnly, ReviewerChip } from '../../components/ReadOnly.js';
import type { ReviewView } from './useReviewView.js';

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

/** Disabled on a draft with the reason, still in the tab order so the reason can be reached. */
function Approve({ reviewing }: { reviewing: Reviewing }) {
  const reason = reviewing.draftReason;
  return (
    <button
      type="button"
      className="icon-btn decide is-approve"
      aria-label={reason ? `Approve. ${reason}` : 'Approve'}
      aria-disabled={reason !== undefined}
      aria-pressed={reviewing.approved}
      {...tip(reason ? `Approve (a): ${reason}` : 'Approve (a)')}
      onClick={reviewing.approve}
    >
      <Icon name="approve" />
    </button>
  );
}

export function ReviewActions(props: {
  reviewing: Reviewing;
  checked: CheckedHere;
  view: ReviewView;
  /** Break UI's findings on the screen. */
  broke: number;
  /** In place of the decisions. */
  actions?: ReactNode;
}) {
  const { reviewing, checked, view, broke, actions } = props;
  return (
    <nav className="rv-loop" aria-label="Review">
      <Talk reviewing={reviewing} />
      <Checks reviewing={reviewing} checked={checked} broke={broke} />
      <span className="vsep" aria-hidden="true" />
      <button
        type="button"
        className="icon-btn"
        aria-label="Previous state"
        {...tip(`Previous: ${view.previous} (k or ←)`)}
        onClick={() => view.step(-1)}
      >
        <Icon name="prev" />
      </button>
      <span className="pos dz-pos">
        {view.index + 1} / {view.total}
      </span>
      <button
        type="button"
        className="icon-btn"
        aria-label="Next state"
        {...tip(`Next: ${view.next} (j or →)`)}
        onClick={() => view.step(1)}
      >
        <Icon name="next" />
      </button>
      {actions !== undefined ? (
        actions
      ) : reviewing.readOnly ? (
        <>
          <span className="vsep" aria-hidden="true" />
          <ReadOnly />
        </>
      ) : (
        <>
          <span className="vsep" aria-hidden="true" />
          <Approve reviewing={reviewing} />
          <ReviewerChip />
        </>
      )}
    </nav>
  );
}
