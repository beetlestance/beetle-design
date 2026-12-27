/* One comment of screenshots: its number and status, its words, whom it is from, and what can be
   done with it. */
import { useEffect, useId, useRef, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import type { ReplyRef } from '@beetle-design/contracts';
import { useProjectRole } from '../../app/account.js';
import { personOf, type People } from '../../app/people.js';
import { AsItWas } from '../../components/AsItWas.js';
import { Who } from '../../components/Avatar.js';
import { tip } from '../../components/HoverLabel.js';
import { when } from '../home/when.js';
import { clearedOn, useRevisionName } from './revisions.js';
import { Icon } from '../../components/Icon.js';
import { CommentEdit, OwnActions } from '../../components/OwnComment.js';
import { CommentAnswers, ReplyButton, useAnswering, type Answering } from '../../components/CommentAnswer.js';
import { CommentHistory, OWN_TEXT, useEditing } from '../../components/CommentHistory.js';
import { commentLink } from './commentLink.js';
import { blobUrl, type ReviewModel, type Shot } from './model.js';
import { isOwnOpen } from './reviewEdits.js';
import { checkComment, checkFix, fixNote, isOpen, type CommentStatus, type ReviewComment } from './reviewState.js';
import { labelOf } from './selection.js';
import type { CommentLinks } from './useCommentLinks.js';
import { useRevisionInfo, useRevisionLabel, type RevisionInfo } from './useRevisionLabel.js';

export const at = (iso: string | undefined) => (iso ? when.format(new Date(iso)) : undefined);

const STATUS: Record<CommentStatus, string> = {
  open: 'Open',
  fixed: 'Fixed',
  resolved: 'Resolved',
  reopened: 'Reopened',
};

/** Said only when something is off: the screenshot is gone, or a fix did not change it. A fixed
    comment is checked against the revision with the fix (`fix`). */
function checkLine(model: ReviewModel, c: ReviewComment, fix: RevisionInfo, name: string): string | undefined {
  if (c.status === 'fixed') return fixNote(checkFix(c, fix.sha256Of), name);
  return checkComment(model, c) === 'removed' ? 'Not in this version.' : undefined;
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
  /** `reason`: what is still wrong, on reopening. */
  onMove: (comment: ReviewComment, to: 'resolved' | 'reopened', reason?: string) => Promise<boolean>;
  onReply: (comment: ReviewComment, text: string) => Promise<boolean>;
  onRewrite: (comment: ReviewComment, text: string) => Promise<boolean>;
  /** Changes the words of the reader's own reply. */
  onReword: (comment: ReviewComment, reply: ReplyRef, text: string) => Promise<boolean>;
  onRemove: (comment: ReviewComment) => Promise<boolean>;
  onShowShot: (shot: Shot) => void;
  /** Copy link, and the comment a link opened. */
  /** `copy` is left out where a comment has no address of its own. */
  links: Omit<CommentLinks, 'copy'> & { copy?: CommentLinks['copy'] | undefined };
}

/** A revision as a fix in the history names it. */
function FixedIn({ model, id }: { model: ReviewModel; id: string }) {
  const nameOf = useRevisionName(model.project.id);
  return nameOf(id, useRevisionLabel(model, id));
}

/** The way to the comment on the version it was made on, while that version has its pictures. */
function SeeThen({ model, comment, caseId }: { model: ReviewModel; comment: ReviewComment; caseId: string }) {
  if (useRevisionInfo(model, comment.revision).cleared) return null;
  const target = { project: model.project.id, revision: comment.revision, caseId, shot: comment.shot };
  return (
    <Link className="cm-was" to={commentLink('', { ...target, comment: comment.id })}>
      See it as it was
    </Link>
  );
}

/** The comment's state, which is also the way to it when another screenshot holds it; without a
    state's name, the screenshot's own. */
function WayThere(props: {
  model: ReviewModel;
  to: Shot | undefined;
  state: string | undefined;
  onShowShot: (shot: Shot) => void;
}) {
  const { model, to, state, onShowShot } = props;
  if (!to) return state === undefined ? null : <span className="cm-from">{state}</span>;
  const said = `Show ${shotLabel(model, to)}`;
  return (
    <button
      type="button"
      className="cm-go"
      aria-label={state === undefined ? undefined : `${state}: ${said}`}
      {...(state !== undefined && tip(said))}
      onClick={() => onShowShot(to)}
    >
      {state ?? said}
    </button>
  );
}

/** The comment's number, status, the shot it was made on when another is shown, and Copy link. */
function CommentHead(props: {
  model: ReviewModel;
  comment: ReviewComment;
  n: number;
  current: Shot | undefined;
  /** The state it is on, said in a whole screen's list. */
  state?: string | undefined;
  /** The version it was made on, when that is not the one on screen. */
  from: string | undefined;
  /** The case it is on, under which that version has it. */
  caseId: string;
  /** A fix that did not show on the screenshot: the reviewer has to look. */
  check: boolean;
  onShowShot: (shot: Shot) => void;
  onCopy: ((comment: ReviewComment) => void) | undefined;
  /** The author's actions, when the reader is its author and it is open, and Reply. */
  own: ReactNode;
}) {
  const { model, comment: c, n, current, from, caseId, check, onShowShot, onCopy, own, state } = props;
  const shot = model.shotById(c.shot);
  const elsewhere = shot && shot.id !== current?.id ? shot : undefined;
  return (
    <div className="cm-head">
      <span className="cm-n" aria-hidden="true">
        {n}
      </span>
      <span className="cm-status">{check ? `${STATUS[c.status]} · check it` : STATUS[c.status]}</span>
      <WayThere model={model} to={elsewhere} state={state} onShowShot={onShowShot} />
      {from && <span className="cm-from">from {from}</span>}
      <span className="cm-end">
        {from && <SeeThen model={model} comment={c} caseId={caseId} />}
        <span className="cm-tools">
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
        </span>
      </span>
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
      onResolve={() => void onMove(c, 'resolved')}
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

/** How the screenshot was: for a comment from an earlier version, or one whose screenshot is gone. */
function Was({ model, comment, revision }: { model: ReviewModel; comment: ReviewComment; revision: string }) {
  const { cleared } = useRevisionInfo(model, comment.revision);
  if (comment.revision === model.revision.id && model.shotById(comment.shot)) return null;
  if (cleared)
    return (
      <p className="cm-check">
        The pictures of {revision} {clearedOn(cleared)}.
      </p>
    );
  return (
    <AsItWas id={comment.id}>
      <img className="cm-shot" src={blobUrl(comment.sha256)} alt={`How it was in ${revision}`} loading="lazy" />
    </AsItWas>
  );
}

function Answers(props: Actions & { comment: ReviewComment; answering: Answering }) {
  const { comment: c, answering, saving, readOnly, onMove, onReply } = props;
  if (readOnly) return null;
  return (
    <CommentAnswers
      status={c.status}
      answering={answering}
      saving={saving}
      onResolve={() => void onMove(c, 'resolved')}
      onReopen={(text, done) => void onMove(c, 'reopened', text || undefined).then((saved) => saved && done())}
      onReply={(text, done) => void onReply(c, text).then((saved) => saved && done())}
    />
  );
}

type Editing = ReturnType<typeof useEditing>;

/** Rewording the reader's own replies; none for a Viewer. */
function wordsOf({ readOnly, you, saving, onReword }: Actions, comment: ReviewComment, editing: Editing) {
  if (readOnly) return undefined;
  const onSave = (reply: ReplyRef, text: string, done: () => void) =>
    void onReword(comment, reply, text).then((saved) => saved && done());
  return { editing, you, saving, onSave };
}

/** The versions a comment names: the one it was made on, the one with its fix, and what is off. */
function useVersionsOf(model: ReviewModel, c: ReviewComment) {
  const nameOf = useRevisionName(model.project.id);
  const made = useRevisionLabel(model, c.revision);
  const fixed = c.resolution?.revision ?? c.revision;
  const fix = useRevisionInfo(model, fixed);
  const fixName = nameOf(fixed, fix.label);
  const from = { earlier: c.revision !== model.revision.id, name: nameOf(c.revision, made) };
  return { from, fixName, line: checkLine(model, c, fix, fixName) };
}

/** What is off about its screenshot. For a fix that does not show here the status says to check it,
    and the note is plain words. */
const OffLine = ({ line, fix }: { line: string | undefined; fix: boolean }) =>
  line ? <p className={fix ? 'cm-where' : 'cm-check'}>{line}</p> : null;

export function CommentItem(
  props: {
    model: ReviewModel;
    comment: ReviewComment;
    caseId: string;
    n: number;
    current: Shot | undefined;
    people?: People | undefined;
    state?: string | undefined;
  } & Actions,
) {
  const { model, comment: c, n, current, people, readOnly, you, onShowShot, links } = props;
  const editing = useEditing();
  const { from, fixName, line } = useVersionsOf(model, c);
  const linked = links.target === c.id;
  const ref = useLinkFocus(links.focusId === c.id, links.onFocused);
  const textId = useId();
  const answering = useAnswering();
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
        from={from.earlier ? from.name : undefined}
        caseId={props.caseId}
        state={props.state}
        check={c.status === 'fixed' && line !== undefined}
        onShowShot={onShowShot}
        onCopy={links.copy}
        own={
          <>
            <Own {...props} onEdit={() => editing.setOpen(OWN_TEXT)} />
            {!readOnly && c.status !== 'resolved' && <ReplyButton answering={answering} n={n} />}
          </>
        }
      />
      <OffLine line={line} fix={c.status === 'fixed'} />
      <Words
        {...props}
        textId={textId}
        editing={editing.open === OWN_TEXT && isOwnOpen(c, you)}
        onDone={() => editing.done(OWN_TEXT)}
      />
      <Was model={model} comment={c} revision={from.name} />
      <p className="cm-where">
        <Who person={personOf(people, c.by)} />
        {` · ${at(c.at) ?? ''}`}
      </p>
      <CommentHistory
        comment={c}
        people={people}
        versionOf={({ revision }) =>
          revision === undefined || revision === c.resolution?.revision ? (
            fixName
          ) : (
            <FixedIn model={model} id={revision} />
          )
        }
        words={wordsOf(props, c, editing)}
      />
      <Answers {...props} answering={answering} />
    </li>
  );
}
