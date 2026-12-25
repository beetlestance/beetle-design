/* The Comments tab of Review's right panel. */
import { useState } from 'react';
import { personOf, type People } from '../../app/people.js';
import { tip } from '../../components/HoverLabel.js';
import { PanelTabs } from '../../components/PanelTabs.js';
import { at, CommentItem, shotLabel, type Actions } from './CommentItem.js';
import type { Case, ReviewModel, Shot } from './model.js';
import {
  decisionNote,
  isOpen,
  markOf,
  STATUS_LABEL,
  type ReviewCase,
  type ReviewComment,
  type Status,
} from './reviewState.js';

const counted = (n: number, what: string) => `${n} ${what} ${n === 1 ? 'comment' : 'comments'}`;

/** "Changes requested · 2 open comments", "Approved · Owner · 3 May", and so on. */
function said({ entry, status, people }: StatusProps): string {
  if (status === 'approved') {
    const by = entry.decidedBy && personOf(people, entry.decidedBy).name;
    return ['Approved', by, at(entry.decidedAt)].filter(Boolean).join(' · ');
  }
  const label = `${STATUS_LABEL[status][0]?.toUpperCase()}${STATUS_LABEL[status].slice(1)}`;
  const n = entry.comments.filter(status === 'fixed' ? (c) => c.status === 'fixed' : isOpen).length;
  return n && status !== 'undecided' ? `${label} · ${counted(n, status === 'fixed' ? 'fixed' : 'open')}` : label;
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

/** The case's status, with Undo on an approval. */
function StatusLine(props: StatusProps & { model: ReviewModel; item: Case; onUndo: (() => void) | undefined }) {
  const { model, item, entry, status, onUndo } = props;
  const note = decisionNote(model, item.id, entry, (shot) => shotLabel(model, shot));
  const before = earlier(props);
  return (
    <p className={`cm-decision is-${markOf(status)}`}>
      <span className="cm-dot" aria-hidden="true" />
      <span>
        <span>
          {said(props)}
          {before && `.${before}`}
        </span>
        {note && <span className="cm-check"> {note}</span>}
      </span>
      {status === 'approved' && onUndo && (
        <button type="button" className="btn ghost cm-undo" onClick={onUndo}>
          Undo
        </button>
      )}
    </p>
  );
}

type Numbered = { comment: ReviewComment; n: number };

/** The comments whose screenshot this revision no longer has, folded at the end; open when a link
    names one of them. */
function Earlier(props: { list: Numbered[] } & Omit<Parameters<typeof CommentItem>[0], 'comment' | 'n'>) {
  const { list, ...rest } = props;
  const linked = list.some(({ comment }) => comment.id === rest.links.target);
  const [asked, setAsked] = useState(false);
  const open = asked || linked;
  if (list.length === 0) return null;
  const n = list.length;
  return (
    <>
      <button type="button" className="dz-gone" aria-expanded={open} onClick={() => setAsked(!open)}>
        {`${n} from earlier revisions, on ${n === 1 ? 'a screenshot that is' : 'screenshots that are'} gone`}
      </button>
      {open && (
        <ol className="cm-list">
          {list.map(({ comment, n: number }) => (
            <CommentItem key={comment.id} {...rest} comment={comment} n={number} />
          ))}
        </ol>
      )}
    </>
  );
}

function PanelHead(props: {
  item: Case;
  comments: number;
  findings: number;
  onFindings: () => void;
  onNew: (() => void) | undefined;
  canNew: boolean;
  onClose: () => void;
}) {
  const { comments, findings, onFindings, onNew, canNew, onClose } = props;
  return (
    <div className="thread-head">
      <PanelTabs tab="comments" comments={comments} findings={findings} onTab={onFindings} />
      {onNew && (
        <button
          type="button"
          className="btn ghost panel-new"
          aria-label="New comment"
          onClick={onNew}
          {...tip('New comment (c)')}
          disabled={!canNew}
        >
          New
        </button>
      )}
      <button
        type="button"
        className="icon-btn panel-x"
        aria-label="Hide comments"
        onClick={onClose}
        {...tip('Hide comments (t or Escape)')}
      >
        <span aria-hidden="true">×</span>
      </button>
    </div>
  );
}

function empty(readOnly: boolean): string {
  return readOnly
    ? 'No comments yet.'
    : 'No comments yet. Click a point on the screenshot to pin one, or write a general comment.';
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
    onNew: () => void;
    onUndo: () => void;
    onFindings: () => void;
    onClose: () => void;
  } & Actions,
) {
  const { model, item, entry, status, people, shot, onNew, onUndo, onFindings, onClose, ...actions } = props;
  const numbered = entry.comments.map((comment, i) => ({ comment, n: i + 1 }));
  const gone = numbered.filter(({ comment }) => !model.shotById(comment.shot));
  const here = numbered.filter(({ comment }) => model.shotById(comment.shot));
  const each = { model, current: shot, people, ...actions };
  return (
    <section className="rv-comments" aria-label={`Comments on ${item.title}`}>
      <PanelHead
        item={item}
        comments={numbered.length}
        findings={model.problemsOf(item.id).findings.length}
        onFindings={onFindings}
        onNew={actions.readOnly ? undefined : onNew}
        canNew={shot !== undefined}
        onClose={onClose}
      />
      <StatusLine {...{ model, item, entry, status, people }} onUndo={actions.readOnly ? undefined : onUndo} />
      {numbered.length === 0 && <p className="empty-note">{empty(actions.readOnly)}</p>}
      {here.length > 0 && (
        <ol className="cm-list">
          {here.map(({ comment, n }) => (
            <CommentItem key={comment.id} {...each} comment={comment} n={n} />
          ))}
        </ol>
      )}
      <Earlier list={gone} {...each} />
    </section>
  );
}
