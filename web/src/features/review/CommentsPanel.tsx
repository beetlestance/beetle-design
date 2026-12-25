import { personOf, type People } from '../../app/people.js';
import { Who } from '../../components/Avatar.js';
import { useEffect, useId, useRef, useState, type ReactNode } from 'react';
import { tip } from '../../components/HoverLabel.js';
import { Icon } from '../../components/Icon.js';
import { CommentEdit, OwnActions } from '../../components/OwnComment.js';
import { isOwnOpen } from './reviewEdits.js';
import type { Case, ReviewModel, Shot } from './model.js';
import { labelOf } from './selection.js';
import {
  checkComment,
  checkFix,
  decisionNote,
  fixNote,
  markOf,
  STATUS_LABEL,
  type CommentStatus,
  type ReviewCase,
  type ReviewComment,
  type Status,
} from './reviewState.js';
import { useRevisionInfo, useRevisionLabel, type RevisionInfo } from './useRevisionLabel.js';
import type { CommentLinks } from './useCommentLinks.js';

const when = new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' });
const at = (iso: string | undefined) => (iso ? when.format(new Date(iso)) : undefined);

const STATUS: Record<CommentStatus, string> = {
  open: 'Open',
  fixed: 'Fixed',
  resolved: 'Resolved',
  reopened: 'Reopened',
};

/** The plan's checks on load, as one sentence; nothing when the image is the one commented on
    and the comment is not waiting for the reviewer. A fixed comment is checked against the
    revision with the fix (`fix`). */
function checkLine(model: ReviewModel, c: ReviewComment, fix: RevisionInfo): string | undefined {
  const check = checkComment(model, c);
  if (check === 'removed') return 'Shot removed: it is not in this revision.';
  if (c.status === 'fixed') return fixNote(checkFix(c, fix.sha256Of), fix.label);
  return check === 'changed' ? 'Image changed since this comment.' : undefined;
}

function shotLabel(model: ReviewModel, shot: Shot): string {
  return [labelOf(model.skins, shot.skin), labelOf(model.viewports, shot.viewport), shot.variant]
    .filter(Boolean)
    .join(' · ');
}

interface Actions {
  saving: boolean;
  /** A Viewer's panel: comments and decisions only, nothing that writes. */
  readOnly: boolean;
  /** The actor reading, whose open comments it edits, deletes and resolves. */
  you?: string | undefined;
  onMove: (comment: ReviewComment, to: 'resolved' | 'reopened') => void;
  onRewrite: (comment: ReviewComment, text: string) => Promise<boolean>;
  onRemove: (comment: ReviewComment) => Promise<boolean>;
  onShowShot: (shot: Shot) => void;
  /** Copy link, and the comment a link opened. */
  links: CommentLinks;
}

/** The fix, by whom, and when the comment was resolved, as far as the review records them. */
function Resolution({
  comment: c,
  label,
  people,
}: {
  comment: ReviewComment;
  label: string;
  people?: People | undefined;
}) {
  const resolver = c.status === 'resolved' && c.resolvedBy && personOf(people, c.resolvedBy).name;
  const resolved = resolver ? `Resolved by ${resolver}${c.resolvedAt ? `, ${at(c.resolvedAt)}` : ''}.` : '';
  // Its author resolved it while open: there is no fix to say.
  if (!c.resolution) return resolved ? <p className="cm-res">{resolved}</p> : null;
  const fixer = c.resolution.by && personOf(people, c.resolution.by).name;
  return (
    <p className="cm-res">
      Fixed in {label}
      {fixer && (
        <>
          {' by '}
          <b>{fixer}</b>
        </>
      )}
      : {c.resolution.note}
      {resolved && ` ${resolved}`}
    </p>
  );
}

/** The comment's number, status, the shot it was made on when another is shown, and Copy link. */
function CommentHead(props: {
  model: ReviewModel;
  comment: ReviewComment;
  n: number;
  current: Shot | undefined;
  onShowShot: (shot: Shot) => void;
  onCopy: (comment: ReviewComment) => void;
  /** The author's actions, when the reader is its author and it is open. */
  own: ReactNode;
}) {
  const { model, comment: c, n, current, onShowShot, onCopy, own } = props;
  const shot = model.shotById(c.shot);
  return (
    <div className="cm-head">
      <span className="cm-n" aria-hidden="true">
        {n}
      </span>
      <span className="cm-status">{STATUS[c.status]}</span>
      {shot && shot.id !== current?.id && (
        <button type="button" className="btn ghost" onClick={() => onShowShot(shot)}>
          Show {shotLabel(model, shot)}
        </button>
      )}
      {own}
      <button
        type="button"
        className="icon-btn cm-copy"
        aria-label={`Copy link to comment ${n}`}
        {...tip('Copy link')}
        onClick={() => onCopy(c)}
      >
        <Icon name="link" />
      </button>
    </div>
  );
}

/** A comment opened from a link scrolls into view and takes focus once; it stays outlined. */
function useLinkFocus(focus: boolean, onFocused: () => void) {
  const ref = useRef<HTMLLIElement>(null);
  useEffect(() => {
    const node = ref.current;
    if (!focus || !node) return;
    node.scrollIntoView?.({ block: 'nearest' });
    node.focus({ preventScroll: true });
    onFocused();
  }, [focus, onFocused]);
  return ref;
}

/** Edit, delete and resolve, for the reader's own comment while it is open. */
function Own(props: Actions & { comment: ReviewComment; onEdit: () => void }) {
  const { comment: c, you, saving, readOnly, onMove, onRemove, onEdit } = props;
  if (readOnly || !isOwnOpen(c, you)) return null;
  return (
    <OwnActions
      saving={saving}
      deleting={saving}
      onEdit={onEdit}
      // A failure is said in the banner above the dock.
      onDelete={(done) => void onRemove(c).then(done)}
      onResolve={() => onMove(c, 'resolved')}
      fallback=".rv-comments h2"
    />
  );
}

/** The comment's words, or the box its author changes them in. */
function Words(props: Actions & { comment: ReviewComment; textId: string; editing: boolean; onDone: () => void }) {
  const { comment: c, textId, editing, saving, onRewrite, onDone } = props;
  if (!editing)
    return (
      <p className="cm-text" id={textId}>
        {c.text}
      </p>
    );
  return (
    <CommentEdit
      text={c.text}
      saving={saving}
      onSave={(text, done) => void onRewrite(c, text).then((saved) => saved && done())}
      onDone={onDone}
    />
  );
}

function CommentItem(
  props: {
    model: ReviewModel;
    comment: ReviewComment;
    n: number;
    current: Shot | undefined;
    people?: People | undefined;
  } & Actions,
) {
  const { model, comment: c, n, current, people, saving, readOnly, you, onMove, onShowShot, links } = props;
  const [editing, setEditing] = useState(false);
  const revision = useRevisionLabel(model, c.revision);
  const fix = useRevisionInfo(model, c.resolution?.revision ?? c.revision);
  const line = checkLine(model, c, fix);
  const where = [`revision ${revision}`, at(c.at), c.pin && `pinned at ${c.pin.x}, ${c.pin.y}`].filter(Boolean);
  const linked = links.target === c.id;
  const ref = useLinkFocus(links.focusId === c.id, links.onFocused);
  const textId = useId();
  return (
    <li
      ref={ref}
      className={`cm st-${c.status}${linked ? ' is-linked' : ''}`}
      aria-label={`Comment ${n}, ${STATUS[c.status]}`}
      aria-describedby={textId}
      tabIndex={linked ? -1 : undefined}
    >
      <CommentHead
        model={model}
        comment={c}
        n={n}
        current={current}
        onShowShot={onShowShot}
        onCopy={links.copy}
        own={<Own {...props} onEdit={() => setEditing(true)} />}
      />
      {line && <p className="cm-check">{line}</p>}
      <Words {...props} textId={textId} editing={editing && isOwnOpen(c, you)} onDone={() => setEditing(false)} />
      <p className="cm-where">
        <Who person={personOf(people, c.by)} />
        {` · ${where.join(' · ')}`}
      </p>
      <Resolution comment={c} label={fix.label} people={people} />
      {c.status === 'fixed' && !readOnly && (
        <div className="cm-acts">
          <button type="button" className="btn" disabled={saving} onClick={() => onMove(c, 'resolved')}>
            Resolve
          </button>
          <button type="button" className="btn ghost" disabled={saving} onClick={() => onMove(c, 'reopened')}>
            Reopen
          </button>
        </div>
      )}
    </li>
  );
}

/** The case's status, then who approved and when. */
function StatusLine(props: {
  model: ReviewModel;
  item: Case;
  entry: ReviewCase;
  status: Status;
  people?: People | undefined;
}) {
  const { model, item, entry, status, people } = props;
  const note = decisionNote(model, item.id, entry, (shot) => shotLabel(model, shot));
  const by = entry.decidedBy ? ` by ${personOf(people, entry.decidedBy).name}` : '';
  const approval = entry.decision === 'approved' && `Approved${by}${entry.decidedAt ? `, ${at(entry.decidedAt)}` : ''}`;
  const label = `${STATUS_LABEL[status][0]?.toUpperCase()}${STATUS_LABEL[status].slice(1)}.`;
  return (
    <p className={`cm-decision is-${markOf(status)}`}>
      <span className="cm-dot" aria-hidden="true" />
      <span>
        <span>
          {status === 'approved' && approval ? `${approval}.` : label}
          {status !== 'approved' && approval && ` ${approval}, before that.`}
        </span>
        {note && <span className="cm-check"> {note}</span>}
      </span>
    </p>
  );
}

/** The comments panel (`t`), a side panel as in the reference: the case's status and every
    comment in the order made, numbered as their pins are, with Resolve and Reopen on fixed ones and
    the author's actions on open ones. */
export function CommentsPanel(
  props: {
    model: ReviewModel;
    item: Case;
    entry: ReviewCase;
    status: Status;
    people?: People | undefined;
    shot: Shot | undefined;
    onNew: () => void;
    onClose: () => void;
  } & Actions,
) {
  const { model, item, entry, status, people, shot, onNew, onClose, ...actions } = props;
  const n = entry.comments.length;
  return (
    <section className="rv-comments" aria-label={`Comments on ${item.title}`}>
      <div className="thread-head">
        <h2>{n > 0 ? `Comments · ${n}` : 'Comments'}</h2>
        {!actions.readOnly && (
          <button
            type="button"
            className="btn ghost panel-new"
            onClick={onNew}
            {...tip('New comment (c)')}
            disabled={!shot}
          >
            New comment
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
      <StatusLine model={model} item={item} entry={entry} status={status} people={people} />
      {n === 0 ? (
        <p className="empty-note">
          {actions.readOnly
            ? 'No comments yet.'
            : 'No comments yet. Click a point on the screenshot to pin one, or write a general comment.'}
        </p>
      ) : (
        <ol className="cm-list">
          {entry.comments.map((c, i) => (
            <CommentItem key={c.id} model={model} comment={c} n={i + 1} current={shot} people={people} {...actions} />
          ))}
        </ol>
      )}
    </section>
  );
}
