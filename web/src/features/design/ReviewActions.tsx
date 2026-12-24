/* The review loop at the top right: comments, checks, the screen's states, then Request changes and
   Approve, which only a named version takes. A direction has its own actions in their place. */
import type { ReactNode } from 'react';
import { tip } from '../../components/HoverLabel.js';
import { Icon } from '../../components/Icon.js';
import type { CheckedHere } from './useChecks.js';
import { isOpen, type Reviewing } from './useReviewing.js';
import { ReadOnly, ReviewerChip } from '../../components/ReadOnly.js';

function Talk({ reviewing }: { reviewing: Reviewing }) {
  const open = reviewing.mine.filter(isOpen).length;
  return (
    <button
      type="button"
      className="icon-btn talk"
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

function Checks({ reviewing, checked }: { reviewing: Reviewing; checked: CheckedHere }) {
  const { result, findings } = checked;
  const n = findings.length;
  const said = !result ? 'checking' : result.reason === null ? `${n} found` : 'not checked';
  return (
    <button
      type="button"
      className="icon-btn talk"
      aria-label={`Checks, ${said}`}
      aria-expanded={reviewing.panel === 'checks'}
      {...tip('Checks (h)')}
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

interface DecideProps {
  reviewing: Reviewing;
  decision: 'approved' | 'changes';
  onClick: () => void;
}

/** Disabled on a draft with the reason, still in the tab order so the reason can be reached. */
function Decide({ reviewing, decision, onClick }: DecideProps) {
  const approve = decision === 'approved';
  const name = approve ? 'Approve' : 'Request changes';
  const reason = reviewing.draftReason;
  const key = approve ? 'a' : 'r';
  return (
    <button
      type="button"
      className={approve ? 'icon-btn decide is-approve' : 'icon-btn decide'}
      aria-label={reason ? `${name}. ${reason}` : name}
      aria-disabled={reason !== undefined}
      aria-pressed={reviewing.isDecided(decision)}
      {...tip(reason ? `${name} (${key}): ${reason}` : `${name} (${key})`)}
      onClick={onClick}
    >
      <Icon name={approve ? 'approve' : 'changes'} />
    </button>
  );
}

export function ReviewActions(props: {
  reviewing: Reviewing;
  checked: CheckedHere;
  index: number;
  total: number;
  onStep: (by: number) => void;
  /** In place of the decisions. */
  actions?: ReactNode;
}) {
  const { reviewing, checked, index, total, onStep, actions } = props;
  return (
    <nav className="rv-loop" aria-label="Review">
      <Talk reviewing={reviewing} />
      <Checks reviewing={reviewing} checked={checked} />
      <span className="vsep" aria-hidden="true" />
      <button
        type="button"
        className="icon-btn"
        aria-label="Previous state"
        {...tip('Previous state (k or ←)')}
        onClick={() => onStep(-1)}
      >
        <Icon name="prev" />
      </button>
      <span className="pos dz-pos">
        {index + 1} / {total}
      </span>
      <button
        type="button"
        className="icon-btn"
        aria-label="Next state"
        {...tip('Next state (j or →)')}
        onClick={() => onStep(1)}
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
          <Decide reviewing={reviewing} decision="changes" onClick={reviewing.requestChanges} />
          <Decide reviewing={reviewing} decision="approved" onClick={reviewing.approve} />
          <ReviewerChip />
        </>
      )}
    </nav>
  );
}
