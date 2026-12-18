import { Banner } from '../../components/Banner.js';
import { tip } from '../../components/HoverLabel.js';
import { Icon } from '../../components/Icon.js';
import { ShortLabel } from '../../components/ShortLabel.js';
import { useEffect, useRef } from 'react';
import { useFocusWhileOpen } from './Composer.js';
import type { Commenting } from './useCommenting.js';
import { UNKNOWN_COMMENT } from './commentLink.js';
import { pointSentence } from './pinPlace.js';
import type { CommentLinks } from './useCommentLinks.js';
import { newlyFixed, type SaveNote } from './useReview.js';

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
      <ShortLabel text="Comments" />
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
        <ShortLabel text="Changes" />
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
        <ShortLabel text="Approve" />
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

/** The failed save's banner: what was not saved and why, each refused problem, Try again when it
    may help, and a quiet Dismiss. */
function SaveFailed({ note, saver }: { note: SaveNote; saver: Commenting['saver'] }) {
  return (
    <Banner
      tone="fail"
      action={
        <>
          {note.retry && (
            <button type="button" className="btn ghost" disabled={saver.saving} onClick={saver.retry}>
              Try again
            </button>
          )}
          <button
            type="button"
            className="icon-btn banner-close"
            aria-label="Dismiss"
            {...tip('Dismiss')}
            onClick={saver.clearNote}
          >
            <span aria-hidden="true">×</span>
          </button>
        </>
      }
    >
      {note.text}
      {note.problems && (
        <ul>
          {note.problems.map((p) => (
            <li key={p}>{p}</li>
          ))}
        </ul>
      )}
    </Banner>
  );
}

function Changed({ work }: { work: Commenting }) {
  const { newer, review } = work;
  if (!newer || !review.data) return null;
  const n = newlyFixed(review.data.value, newer);
  const fixed = n === 0 ? '' : `: ${n} comment${n === 1 ? ' is' : 's are'} now marked fixed`;
  return (
    <Banner
      tone="warn"
      action={
        <button type="button" className="btn ghost" disabled={review.isFetching} onClick={() => void review.refetch()}>
          Reload
        </button>
      }
    >
      The review was changed outside this browser, probably by an agent{fixed}.
      {work.composer && ' Your unsent comment is kept.'}
    </Banner>
  );
}

/** Where the clipboard refused Copy link: the link in a read-only field, selected, to copy by hand. */
function LinkField({ link, onClose }: { link: string; onClose: () => void }) {
  const field = useRef<HTMLInputElement>(null);
  useEffect(() => {
    field.current?.focus();
    field.current?.select();
  }, [link]);
  return (
    <div className="saved-ok saved-link">
      <label>
        <span>Copy the link</span>
        <input
          ref={field}
          readOnly
          value={link}
          onKeyDown={(event) => {
            if (event.key === 'Escape') onClose();
          }}
        />
      </label>
      <button type="button" className="icon-btn" aria-label="Dismiss" {...tip('Dismiss (Escape)')} onClick={onClose}>
        <span aria-hidden="true">×</span>
      </button>
    </div>
  );
}

/** The status line's sentence: what was just said (a Viewer's refusal, Link copied), else the last
    save's result, else that the link names a comment the case does not have. */
function sentenceOf(work: Commenting, links: CommentLinks): string | undefined {
  const { note } = work.saver;
  if (work.said) return work.said;
  if (note?.tone === 'ok') return note.text;
  return links.unknown ? UNKNOWN_COMMENT : undefined;
}

/** One banner at a time: a failed save, a review that could not be loaded, or one changed outside
    this browser, in that order. */
function SaveBanner({ work }: { work: Commenting }) {
  const { note } = work.saver;
  if (note?.tone === 'fail') return <SaveFailed note={note} saver={work.saver} />;
  if (!work.review.isError) return <Changed work={work} />;
  return (
    <Banner
      tone="fail"
      action={
        <button type="button" className="btn ghost" onClick={() => void work.review.refetch()}>
          Retry
        </button>
      }
    >
      Comments and decisions could not be loaded: {(work.review.error as Error).message}
    </Banner>
  );
}

/** Save results: a polite status for success; a banner above the dock for a failed save, a review
    that could not be loaded, or one changed outside this browser. Copy link and a link to a
    comment the case does not have say so in the same status line, above the dock. A pin placed
    from the keyboard has its point said there too, unseen: the hint by the point shows it. */
export function SaveStatus({ work, links }: { work: Commenting; links: CommentLinks }) {
  const ok = sentenceOf(work, links);
  const point = work.placing.point;
  return (
    <>
      <SaveBanner work={work} />
      <div className="rv-saved">
        <p role="status" className={ok ? 'saved-ok' : 'sr-only'}>
          {ok ?? (point && pointSentence(point))}
        </p>
        {links.field && <LinkField link={links.field} onClose={links.clearField} />}
      </div>
    </>
  );
}
