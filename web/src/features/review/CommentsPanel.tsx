/* The Comments tab of Review's right panel. */
import { ApproveFoot } from '../../components/ApproveFoot.js';
import { KeepPictures } from '../../components/AsItWas.js';
import { useState } from 'react';
import { personOf, type People } from '../../app/people.js';
import { Fold, ResolvedFold } from '../../components/Fold.js';
import { tip } from '../../components/HoverLabel.js';
import { PanelTabs } from '../design/PanelTabs.js';
import { at, CommentItem, shotLabel, type Actions } from './CommentItem.js';
import type { Case, ReviewModel, Shot } from './model.js';
import { decisionNote, isOpen, type ReviewCase, type ReviewComment, type Status } from './reviewState.js';
import { Message } from '../../components/Message.js';
import { StandingLine } from '../../components/StandingLine.js';
import { PRESS_TO_COMMENT, standingSaid } from '../../components/words.js';

/** "Changes requested · 2 open comments", "Approved · Owner · 3 May", and so on. */
function said({ entry, status, people }: StatusProps): string {
  if (status === 'approved') {
    const by = entry.decidedBy && personOf(people, entry.decidedBy).name;
    return ['Approved', by, at(entry.decidedAt)].filter(Boolean).join(' · ');
  }
  return standingSaid(status, entry.comments.filter(status === 'fixed' ? (c) => c.status === 'fixed' : isOpen).length);
}

/** The approval that a comment has ended since. */
function earlier({ entry, status, people }: StatusProps): string {
  if (status === 'approved' || entry.decision !== 'approved') return '';
  const by = entry.decidedBy ? ` by ${personOf(people, entry.decidedBy).name}` : '';
  return ` Approved${by}${entry.decidedAt ? `, ${at(entry.decidedAt)}` : ''}, before that.`;
}

interface StatusProps {
  entry: ReviewCase;
  status: Status;
  people?: People | undefined;
}

/** The case's status. */
function StatusLine(props: StatusProps & { model: ReviewModel; item: Case; readOnly: boolean }) {
  const { model, item, entry, status, readOnly } = props;
  const note = decisionNote(model, item.id, entry, (shot) => shotLabel(model, shot));
  const before = earlier(props);
  // Who approved and when is at the panel's foot, which a Viewer does not have.
  const atFoot = status === 'approved' && !readOnly;
  if (atFoot && !note) return null;
  return (
    <StandingLine status={status}>
      {!atFoot && (
        <span>
          {said(props)}
          {before && `.${before}`}
        </span>
      )}
      {note && <span className="cm-check"> {note}</span>}
    </StandingLine>
  );
}

type Numbered = { comment: ReviewComment; n: number };
type Each = Omit<Parameters<typeof CommentItem>[0], 'comment' | 'n'>;

function Items({ list, ...each }: { list: Numbered[] } & Each) {
  return (
    <ol className="cm-list">
      {list.map(({ comment, n }) => (
        <CommentItem key={comment.id} {...each} comment={comment} n={n} />
      ))}
    </ol>
  );
}

/** The comments whose screenshot this revision no longer has, folded at the end; open when a link
    names one of them. */
function Earlier(props: { list: Numbered[] } & Each) {
  const { list, links } = props;
  const linked = list.some(({ comment }) => comment.id === links.target);
  const [asked, setAsked] = useState(false);
  const open = asked || linked;
  const n = list.length;
  if (n === 0) return null;
  return (
    <Fold
      label={`${n} from earlier versions, on ${n === 1 ? 'a screenshot that is' : 'screenshots that are'} gone`}
      open={open}
      onToggle={() => setAsked(!open)}
    >
      <Items {...props} />
    </Fold>
  );
}

/** Every comment in the order made: those to deal with, of them those whose screenshot is gone, and
    the resolved ones. Numbers do not change as comments are resolved. */
function List({ numbered, ...each }: { numbered: Numbered[] } & Each) {
  const { model, links } = each;
  const open = numbered.filter(({ comment }) => comment.status !== 'resolved');
  const resolved = numbered.filter(({ comment }) => comment.status === 'resolved');
  const here = open.filter(({ comment }) => model.shotById(comment.shot));
  const gone = open.filter(({ comment }) => !model.shotById(comment.shot));
  return (
    <>
      {numbered.length === 0 &&
        (each.readOnly ? (
          <Message small>
            <p>No comments yet.</p>
          </Message>
        ) : (
          <p className="quiet">{PRESS_TO_COMMENT}</p>
        ))}
      {numbered.length > 0 && open.length === 0 && (
        <Message small>
          <p>No open comments.</p>
        </Message>
      )}
      {here.length > 0 && <Items {...each} list={here} />}
      <Earlier {...each} list={gone} />
      <ResolvedFold ids={resolved.map(({ comment }) => comment.id)} selected={links.target}>
        <Items {...each} list={resolved} />
      </ResolvedFold>
    </>
  );
}

function PanelHead(props: { comments: number; findings: number; onFindings: () => void; onClose: () => void }) {
  const { comments, findings, onFindings, onClose } = props;
  return (
    <div className="thread-head">
      <PanelTabs tab="comments" comments={comments} findings={findings} onTab={onFindings} />
      <button
        type="button"
        className="icon-btn panel-x"
        aria-label="Close the panel"
        onClick={onClose}
        {...tip('Close the panel (t or Escape)')}
      >
        <span aria-hidden="true">×</span>
      </button>
    </div>
  );
}

/** The panel of a state no case implements: nothing to comment on or approve. */
export function NoCommentsPanel({ title, onClose }: { title: string; onClose: () => void }) {
  return (
    <section className="rv-comments" aria-label={`Comments on ${title}`}>
      <PanelHead comments={0} findings={0} onFindings={() => undefined} onClose={onClose} />
      <Message small>
        <p>No comments on this screen state.</p>
      </Message>
    </section>
  );
}

/** The Comments tab of the right panel (`t`): the case's status and every comment in the order
    made, numbered as their pins are, with Resolve and Reopen on fixed ones and the author's actions
    on open ones. */
export function CommentsPanel(
  props: {
    model: ReviewModel;
    item: Case;
    entry: ReviewCase;
    status: Status;
    people?: People | undefined;
    shot: Shot | undefined;
    onFindings: () => void;
    onClose: () => void;
  } & Actions,
) {
  const { model, item, entry, status, people, shot, onFindings, onClose, ...actions } = props;
  const numbered = entry.comments.map((comment, i) => ({ comment, n: i + 1 }));
  const each = { model, current: shot, people, caseId: item.id, ...actions };
  return (
    <section className="rv-comments" aria-label={`Comments on ${item.title}`}>
      <PanelHead
        comments={entry.comments.filter((c) => c.status !== 'resolved').length}
        findings={model.problemsOf(item.id).findings.length}
        onFindings={onFindings}
        onClose={onClose}
      />
      <StatusLine {...{ model, item, entry, status, people }} readOnly={actions.readOnly} />
      <KeepPictures>
        <List {...each} numbered={numbered} />
      </KeepPictures>
      <ApproveFoot />
    </section>
  );
}
