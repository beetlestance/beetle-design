import { personOf, type People } from '../../app/people.js';
import { Who } from '../../components/Avatar.js';
import { useEffect, useId, useRef } from 'react';
import { tip } from '../../components/HoverLabel.js';
import { Icon } from '../../components/Icon.js';
import type { Case, ReviewModel, Shot } from './model.js';
import { labelOf } from './selection.js';
import {
  checkComment,
  checkFix,
  DECISION_LABEL,
  decisionNote,
  fixNote,
  type CommentStatus,
  type ReviewCase,
  type ReviewComment,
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
  /** A Viewer's panel: comments and decisions only, no New comment, Resolve or Reopen. */
  readOnly: boolean;
  onMove: (comment: ReviewComment, to: 'resolved' | 'reopened') => void;
  onShowShot: (shot: Shot) => void;
  /** Copy link, and the comment a link opened. */
  links: CommentLinks;
}

/** The agent's fix, by whom, and when the reviewer resolved it, as far as the review records them. */
function Resolution({
  comment: c,
  label,
  people,
}: {
  comment: ReviewComment;
  label: string;
  people?: People | undefined;
}) {
  if (!c.resolution) return null;
  const fixer = c.resolution.by && personOf(people, c.resolution.by).name;
  const resolver = c.status === 'resolved' && c.resolvedBy && personOf(people, c.resolvedBy).name;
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
      {resolver && ` Resolved by ${resolver}${c.resolvedAt ? `, ${at(c.resolvedAt)}` : ''}.`}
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
}) {
  const { model, comment: c, n, current, onShowShot, onCopy } = props;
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

function CommentItem(
  props: {
    model: ReviewModel;
    comment: ReviewComment;
    n: number;
    current: Shot | undefined;
    people?: People | undefined;
  } & Actions,
) {
  const { model, comment: c, n, current, people, saving, readOnly, onMove, onShowShot, links } = props;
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
      <CommentHead model={model} comment={c} n={n} current={current} onShowShot={onShowShot} onCopy={links.copy} />
      {line && <p className="cm-check">{line}</p>}
      <p className="cm-text" id={textId}>
        {c.text}
      </p>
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

function DecisionLine(props: { model: ReviewModel; item: Case; entry: ReviewCase; people?: People | undefined }) {
  const { model, item, entry, people } = props;
  if (!entry.decision)
    return (
      <p className="cm-decision is-none">
        <span className="cm-dot" aria-hidden="true" />
        <span>Not decided yet.</span>
      </p>
    );
  const note = decisionNote(model, item.id, entry, (shot) => shotLabel(model, shot));
  const by = entry.decidedBy ? ` by ${personOf(people, entry.decidedBy).name}` : '';
  return (
    <p className={`cm-decision is-${entry.decision}`}>
      <span className="cm-dot" aria-hidden="true" />
      <span>
        <span>
          {DECISION_LABEL[entry.decision][0]?.toUpperCase()}
          {DECISION_LABEL[entry.decision].slice(1)}
          {by}
          {entry.decidedAt && `, ${at(entry.decidedAt)}`}.
        </span>
        {note && <span className="cm-check"> {note}</span>}
      </span>
    </p>
  );
}

/** The comments panel (`t`), a side panel as in the reference: the case's decision and every
    comment in the order made, numbered as their pins are, with Resolve and Reopen on fixed ones. */
export function CommentsPanel(
  props: {
    model: ReviewModel;
    item: Case;
    entry: ReviewCase;
    people?: People | undefined;
    shot: Shot | undefined;
    onNew: () => void;
    onClose: () => void;
  } & Actions,
) {
  const { model, item, entry, people, shot, onNew, onClose, ...actions } = props;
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
      <DecisionLine model={model} item={item} entry={entry} people={people} />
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
