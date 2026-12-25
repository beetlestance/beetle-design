/* The comments on screens the version on view no longer has: answered here, without opening an old
   version. */
import { tip } from '../../components/HoverLabel.js';
import { DesignCommentItem } from './DesignCommentItem.js';
import type { Reviewing } from './useReviewing.js';
import type { ReadyWorkspace } from './workspace.js';

export function GoneComments({ workspace, reviewing }: { workspace: ReadyWorkspace; reviewing: Reviewing }) {
  const { gone, writes } = reviewing;
  return (
    <section className="rv-comments dz-comments" aria-label="Comments on screens that are gone">
      <div className="thread-head">
        <h2>On a screen that is gone</h2>
        <button
          type="button"
          className="icon-btn panel-x"
          aria-label="Hide comments"
          onClick={() => reviewing.setPanel('none')}
          {...tip('Hide comments (t)')}
        >
          <span aria-hidden="true">×</span>
        </button>
      </div>
      {writes.error && (
        <p className="cm-check" role="alert">
          {writes.error.message}
        </p>
      )}
      {gone.length === 0 ? (
        <p className="empty-note">Nothing is waiting on a screen that is gone.</p>
      ) : (
        <ul className="cm-list">
          {gone.map((placed) => (
            <DesignCommentItem key={placed.comment.id} {...{ workspace, placed, reviewing }} />
          ))}
        </ul>
      )}
    </section>
  );
}
