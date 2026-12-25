/* One comment of screenshots: its number and status, its words, whom it is from, and what can be
   done with it. */
import { useEffect, useId, useRef, useState, type ReactNode } from 'react';
import { useProjectRole } from '../../app/account.js';
import { personOf, type People } from '../../app/people.js';
import { Who } from '../../components/Avatar.js';
import { tip } from '../../components/HoverLabel.js';
import { Icon } from '../../components/Icon.js';
import { CommentEdit, OwnActions } from '../../components/OwnComment.js';
import { blobUrl, type ReviewModel, type Shot } from './model.js';
import { isOwnOpen } from './reviewEdits.js';
import { checkComment, checkFix, fixNote, isOpen, type CommentStatus, type ReviewComment } from './reviewState.js';
import { labelOf } from './selection.js';
import type { CommentLinks } from './useCommentLinks.js';
import { useRevisionInfo, useRevisionLabel, type RevisionInfo } from './useRevisionLabel.js';

const when = new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' });
export const at = (iso: string | undefined) => (iso ? when.format(new Date(iso)) : undefined);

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

export function shotLabel(model: ReviewModel, shot: Shot): string {
  return [labelOf(model.skins, shot.skin), labelOf(model.viewports, shot.viewport), shot.variant]
    .filter(Boolean)
    .join(' · ');
}

export interface Actions {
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
  /** `copy` is left out where a comment has no address of its own. */
  links: Omit<CommentLinks, 'copy'> & { copy?: CommentLinks['copy'] | undefined };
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
  // Resolved while open: there is no fix to say.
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
  onCopy: ((comment: ReviewComment) => void) | undefined;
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
      {onCopy && (
        <button
          type="button"
          className="icon-btn cm-copy"
          aria-label={`Copy link to comment ${n}`}
          {...tip('Copy link')}
          onClick={() => onCopy(c)}
        >
          <Icon name="link" />
        </button>
      )}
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

/** Edit, delete and resolve, for the reader's own comment while it is open; an Admin resolves anyone's. */
function Own(props: Actions & { comment: ReviewComment; onEdit: () => void }) {
  const { comment: c, you, saving, readOnly, onMove, onRemove, onEdit } = props;
  const admin = useProjectRole() === 'admin';
  const own = isOwnOpen(c, you);
  if (readOnly || !(own || (admin && isOpen(c)))) return null;
  return (
    <OwnActions
      own={own}
      saving={saving}
      deleting={saving}
      onEdit={onEdit}
      // A failure is said in the banner above the dock.
      onDelete={(done) => void onRemove(c).then(done)}
      onResolve={() => onMove(c, 'resolved')}
      fallback=".rv-comments .pt-tab"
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

/** How the screenshot was, when the revision no longer has it. */
function Was({ model, comment, revision }: { model: ReviewModel; comment: ReviewComment; revision: string }) {
  if (model.shotById(comment.shot)) return null;
  return <img className="cm-shot" src={blobUrl(comment.sha256)} alt={`How it was in ${revision}`} loading="lazy" />;
}

/** Resolve or reopen a fixed comment. */
function Verdict({ comment, saving, onMove }: Pick<Actions, 'saving' | 'onMove'> & { comment: ReviewComment }) {
  return (
    <div className="cm-acts">
      <button type="button" className="btn" disabled={saving} onClick={() => onMove(comment, 'resolved')}>
        Resolve
      </button>
      <button type="button" className="btn ghost" disabled={saving} onClick={() => onMove(comment, 'reopened')}>
        Reopen
      </button>
    </div>
  );
}

/** "revision v2 · 3 May · pinned at 10, 20"; "from v1" for an earlier one. */
function whereOf(model: ReviewModel, c: ReviewComment, revision: string): string {
  const from = c.revision === model.revision.id ? 'revision' : 'from';
  const pin = c.pin && `pinned at ${c.pin.x}, ${c.pin.y}`;
  return [`${from} ${revision}`, at(c.at), pin].filter(Boolean).join(' · ');
}

export function CommentItem(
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
  const where = whereOf(model, c, revision);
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
      <Was model={model} comment={c} revision={revision} />
      <p className="cm-where">
        <Who person={personOf(people, c.by)} />
        {` · ${where}`}
      </p>
      <Resolution comment={c} label={fix.label} people={people} />
      {c.status === 'fixed' && !readOnly && <Verdict comment={c} saving={saving} onMove={onMove} />}
    </li>
  );
}
