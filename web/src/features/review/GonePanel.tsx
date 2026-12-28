/* The right panel for comments on screens that are gone: each under its old name, with the agent's
   note, how the screenshot was, and Resolve or Reopen. */
import { SidePanel } from '../../components/SidePanel.js';
import { shift } from '../../components/motion.js';
import { ApproveFoot } from '../../components/ApproveFoot.js';
import { KeepPictures } from '../../components/AsItWas.js';
import { ResolvedFold } from '../../components/Fold.js';
import { tip } from '../../components/HoverLabel.js';
import { CommentItem } from './CommentItem.js';
import { goneComments, type GoneComment } from './gone.js';
import type { ReviewModel } from './model.js';
import type { Commenting } from './useCommenting.js';
import type { CommentLinks } from './useCommentLinks.js';
import { Message } from '../../components/Message.js';

interface PanelProps {
  model: ReviewModel;
  work: Commenting;
  links: CommentLinks;
  onClose: () => void;
}

function Comments({ model, work, links, list }: PanelProps & { list: GoneComment[] }) {
  return list.map(({ caseId, comment }) => (
    <div key={comment.id} className="pn-gone">
      <h3>
        <code>{caseId}</code>
      </h3>
      <ol className="cm-list">
        <CommentItem
          model={model}
          comment={comment}
          caseId={caseId}
          n={1}
          current={undefined}
          people={work.people}
          you={work.you}
          saving={work.saver.saving}
          readOnly={work.readOnly}
          onMove={(c, to, reason) => work.move(c, to, reason, caseId)}
          onReply={(c, text) => work.reply(c, text, caseId)}
          onRewrite={(c, text) => work.rewrite(c, text, caseId)}
          onReword={(c, reply, text) => work.reword(c, reply, text, caseId)}
          onRemove={(c) => work.remove(c, caseId)}
          onShowShot={() => undefined}
          links={{ ...links, copy: undefined }}
        />
      </ol>
    </div>
  ));
}

export function GonePanel(props: PanelProps) {
  const { model, work, links, onClose } = props;
  const list = goneComments(model, work.file);
  const resolved = goneComments(model, work.file, true);
  return (
    <SidePanel className="rv-comments" aria-label="Comments on screens that are gone">
      <div className="thread-head">
        <h2>Gone screens</h2>
        <button
          type="button"
          className="icon-btn panel-x"
          aria-label="Close the panel"
          onClick={() => shift(onClose)}
          {...tip('Close the panel (Escape)')}
        >
          <span aria-hidden="true">×</span>
        </button>
      </div>
      {list.length === 0 && (
        <Message small>
          <p>{resolved.length ? 'No open comments.' : 'Nothing left here.'}</p>
        </Message>
      )}
      {list.length > 0 && (
        <p className="pn-where">{`${list.length} ${list.length === 1 ? 'comment' : 'comments'} on screens that are gone`}</p>
      )}
      <KeepPictures>
        <Comments {...props} list={list} />
        <ResolvedFold ids={resolved.map(({ comment }) => comment.id)} selected={links.target}>
          <Comments {...props} list={resolved} />
        </ResolvedFold>
      </KeepPictures>
      <ApproveFoot />
    </SidePanel>
  );
}
