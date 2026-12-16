import { tip } from '../../components/HoverLabel.js';
import { Icon } from '../../components/Icon.js';
import type { ReactNode } from 'react';
import { useFocusWhileOpen } from './Composer.js';
import type { Commenting } from './useCommenting.js';

/** First in the review loop: the comments panel (`t`), a speech bubble with the count of open
    comments beside it in neutral chrome. */
export function CommentsButton(props: {
  work: Commenting;
  open: boolean;
  onToggle: () => void;
  /** Why commenting is off here (a removed capture), when it is. */
  locked?: string | undefined;
}) {
  const { work, open, onToggle, locked } = props;
  const label = work.open ? `Comments, ${work.open} open` : 'Comments';
  return (
    <button
      type="button"
      className="icon-btn talk"
      aria-expanded={open}
      aria-label={label}
      {...tip(locked ? `Comments: ${locked}` : 'Comments (t)')}
      disabled={locked !== undefined}
      onClick={onToggle}
    >
      <Icon name="comment" />
      {work.open > 0 && (
        <span className="count-dot" aria-hidden="true">
          {work.open}
        </span>
      )}
    </button>
  );
}

/** Last in the review loop: Request changes (`r`) and Approve (`a`), the one strong fill on screen
    (decision 012). Each is pressed while it is the case's decision. */
export function DecideButtons({ work, locked }: { work: Commenting; locked?: string | undefined }) {
  const decision = work.entry.decision;
  const off = !work.ready || work.saver.saving || locked !== undefined;
  return (
    <>
      <button
        type="button"
        className="icon-btn decide"
        aria-label="Request changes"
        aria-pressed={decision === 'changes'}
        {...tip(locked ? `Request changes: ${locked}` : 'Request changes (r): needs a comment')}
        disabled={off}
        onClick={work.requestChanges}
      >
        <Icon name="changes" />
      </button>
      <button
        type="button"
        className="icon-btn decide is-approve"
        aria-label="Approve"
        aria-pressed={decision === 'approved'}
        {...tip(locked ? `Approve: ${locked}` : 'Approve (a)')}
        disabled={off}
        onClick={() => work.approve()}
      >
        <Icon name="approve" />
      </button>
    </>
  );
}

/** Approving with open comments asks first (review-file plan). Focus starts on Cancel. */
export function ConfirmApprove({ work }: { work: Commenting }) {
  const cancel = useFocusWhileOpen<HTMLButtonElement>();
  const n = work.open;
  return (
    // eslint-disable-next-line jsx-a11y-x/no-noninteractive-element-interactions -- Escape cancels from either button
    <div
      className="rv-confirm"
      role="alertdialog"
      aria-modal="false"
      aria-labelledby="confirm-title"
      onKeyDown={(event) => {
        if (event.key === 'Escape') {
          event.preventDefault();
          work.cancelApprove();
        }
      }}
    >
      <p id="confirm-title">
        This case has {n} open comment{n === 1 ? '' : 's'}. Approve anyway?
      </p>
      <div className="composer-foot">
        <button ref={cancel} type="button" className="btn ghost" onClick={work.cancelApprove}>
          Cancel
        </button>
        <button type="button" className="btn" onClick={() => work.approve(true)}>
          Approve anyway
        </button>
      </div>
    </div>
  );
}

function Failed({ text, problems, action }: { text: string; problems?: string[] | undefined; action: ReactNode }) {
  return (
    <div className="saved-fail">
      <p>{text}</p>
      {problems && (
        <ul>
          {problems.map((p) => (
            <li key={p}>{p}</li>
          ))}
        </ul>
      )}
      {action}
    </div>
  );
}

/** Save results for everyone: a polite status for success, an alert for a refusal, with each
    problem the installation named as its own sentence. Loading problems are said here too. */
export function SaveStatus({ work }: { work: Commenting }) {
  const { note, clearNote } = work.saver;
  const ok = note?.tone === 'ok' ? note.text : undefined;
  const failed = note?.tone === 'fail' ? note : undefined;
  const loadError = work.review.isError ? (work.review.error as Error).message : undefined;
  return (
    <div className="rv-saved">
      <p role="status" className={ok ? 'saved-ok' : 'sr-only'}>
        {ok}
      </p>
      {failed && (
        <div role="alert">
          <Failed
            text={failed.text}
            problems={failed.problems}
            action={
              <button type="button" className="btn ghost" onClick={clearNote}>
                Dismiss
              </button>
            }
          />
        </div>
      )}
      {loadError && (
        <div role="alert">
          <Failed
            text={`Comments and decisions could not be loaded: ${loadError}`}
            action={
              <button type="button" className="btn ghost" onClick={() => void work.review.refetch()}>
                Retry
              </button>
            }
          />
        </div>
      )}
    </div>
  );
}
