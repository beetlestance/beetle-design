import { ApiError } from '../../app/api.js';
import { useEffect } from 'react';
import { Banner } from '../../components/Banner.js';
import { tip } from '../../components/HoverLabel.js';
import { Icon } from '../../components/Icon.js';
import { LinkField } from '../../components/LinkField.js';
import type { Commenting } from './useCommenting.js';
import { StatusDot, type Tone } from '../../components/StatusDot.js';
import { LINK_COPIED, UNKNOWN_COMMENT } from './commentLink.js';
import { pointSentence } from './pinPlace.js';
import type { CommentLinks } from './useCommentLinks.js';
import { newlyFixed, type SaveNote } from './useReview.js';

function useEscape(run: () => void) {
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !event.defaultPrevented) run();
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  });
}

/** The failed save's banner: what was not saved and why, each refused problem, and Try again
    when it may help, else a quiet Dismiss. Escape dismisses either. */
function SaveFailed({ note, saver }: { note: SaveNote; saver: Commenting['saver'] }) {
  useEscape(saver.clearNote);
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
          {!note.retry && (
            <button
              type="button"
              className="icon-btn banner-close"
              aria-label="Dismiss"
              {...tip('Dismiss')}
              onClick={saver.clearNote}
            >
              <Icon name="close" />
            </button>
          )}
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
  const said =
    n === 0 ? 'The review was changed elsewhere.' : `An agent marked ${n} comment${n === 1 ? '' : 's'} fixed.`;
  return (
    <Banner
      tone="info"
      action={
        <button type="button" className="btn ghost" disabled={review.isFetching} onClick={() => void review.refetch()}>
          Reload
        </button>
      }
    >
      {said}
      {work.composer && ' Your unsent comment is kept.'}
    </Banner>
  );
}

/** The status line's sentence: what was just said (a Viewer's refusal, Link copied), else the last
    save's result, else that the link names a comment the case does not have. */
function sentenceOf(work: Commenting, links: CommentLinks): { text: string | undefined; tone: Tone } {
  const { note } = work.saver;
  if (work.said) return { text: work.said, tone: work.said === LINK_COPIED ? 'info' : 'warn' };
  if (note?.tone === 'ok') return { text: note.text, tone: 'info' };
  return { text: links.unknown ? UNKNOWN_COMMENT : undefined, tone: 'warn' };
}

/** `unread`: the Comments tab says why itself. One banner at a time: a failed save, a review that could not be loaded, or one changed outside
    this browser, in that order. */
function SaveBanner({ work, unread }: { work: Commenting; unread: boolean }) {
  const { note } = work.saver;
  if (note?.tone === 'fail') return <SaveFailed note={note} saver={work.saver} />;
  if (!work.review.isError) return <Changed work={work} />;
  // The tab gives the reason; the banner says it is the installation.
  const unreachable = work.review.error instanceof ApiError && work.review.error.code === 'unreachable';
  if (unread && !unreachable) return null;
  return (
    <Banner
      tone="fail"
      action={
        <button type="button" className="btn ghost" onClick={() => void work.review.refetch()}>
          Retry
        </button>
      }
    >
      {unread ? (
        'Beetle Design is not answering'
      ) : (
        <>Comments and decisions could not be loaded: {(work.review.error as Error).message}</>
      )}
    </Banner>
  );
}

/** Save results: a polite status for success; a banner above the dock for a failed save, a review
    that could not be loaded, or one changed outside this browser. Copy link and a link to a
    comment the case does not have say so in the same status line, above the dock. A pin placed
    from the keyboard has its point said there too, unseen: the hint by the point shows it. */
export function SaveStatus(props: { work: Commenting; links: CommentLinks; unread: boolean }) {
  const { work, links, unread } = props;
  const { text: ok, tone } = sentenceOf(work, links);
  // Said but not shown: an approval, which its button says.
  const unseen = !ok || (ok === work.saver.note?.text && work.saver.note.quiet === true);
  const point = work.placing.point;
  return (
    <>
      <SaveBanner work={work} unread={unread} />
      <div className="rv-saved">
        <p role="status" className={unseen ? 'sr-only' : 'saved-ok'}>
          {!unseen && <StatusDot tone={tone} />}
          {ok ?? (point && pointSentence(point))}
        </p>
        {links.field && <LinkField label="Copy the link" link={links.field} onClose={links.clearField} />}
      </div>
    </>
  );
}
