/* The right panel for comments on screens that are gone: each under its old name, with the agent's
   note, how the screenshot was, and Resolve or Reopen. */
import { tip } from '../../components/HoverLabel.js';
import { CommentItem } from './CommentItem.js';
import type { GoneComment } from './gone.js';
import type { ReviewModel } from './model.js';
import type { Commenting } from './useCommenting.js';
import type { CommentLinks } from './useCommentLinks.js';

export function GonePanel(props: {
  model: ReviewModel;
  list: GoneComment[];
  work: Commenting;
  links: CommentLinks;
  onClose: () => void;
}) {
  const { model, list, work, links, onClose } = props;
  return (
    <section className="rv-comments" aria-label="Comments on screens that are gone">
      <div className="thread-head">
        <h2>Gone screens</h2>
        <button
          type="button"
          className="icon-btn panel-x"
          aria-label="Hide comments"
          onClick={onClose}
          {...tip('Hide comments (Escape)')}
        >
          <span aria-hidden="true">×</span>
        </button>
      </div>
      {list.length === 0 && <p className="empty-note">Nothing left here.</p>}
      {list.map(({ caseId, comment }) => (
        <div key={comment.id} className="pn-gone">
          <h3>
            <code>{caseId}</code>
          </h3>
          <ol className="cm-list">
            <CommentItem
              model={model}
              comment={comment}
              n={1}
              current={undefined}
              people={work.people}
              you={work.you}
              saving={work.saver.saving}
              readOnly={work.readOnly}
              onMove={(c, to) => work.move(c, to, caseId)}
              onRewrite={(c, text) => work.rewrite(c, text, caseId)}
              onRemove={(c) => work.remove(c, caseId)}
              onShowShot={() => undefined}
              links={{ ...links, copy: undefined }}
            />
          </ol>
        </div>
      ))}
    </section>
  );
}
