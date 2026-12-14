import { tip } from '../../components/HoverLabel.js';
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
  onMove: (comment: ReviewComment, to: 'resolved' | 'reopened') => void;
  onShowShot: (shot: Shot) => void;
}

function CommentItem(
  props: { model: ReviewModel; comment: ReviewComment; n: number; current: Shot | undefined } & Actions,
) {
  const { model, comment: c, n, current, saving, onMove, onShowShot } = props;
  const shot = model.shotById(c.shot);
  const revision = useRevisionLabel(model, c.revision);
  const fix = useRevisionInfo(model, c.resolution?.revision ?? c.revision);
  const line = checkLine(model, c, fix);
  const where = [`revision ${revision}`, at(c.at), c.pin && `pinned at ${c.pin.x}, ${c.pin.y}`].filter(Boolean);
  return (
    <li className={`cm st-${c.status}`} aria-label={`Comment ${n}, ${STATUS[c.status]}`}>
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
      </div>
      {line && <p className="cm-check">{line}</p>}
      <p className="cm-text">{c.text}</p>
      <p className="cm-where">{where.join(' · ')}</p>
      {c.resolution && (
        <p className="cm-res">
          Fixed in {fix.label}: {c.resolution.note}
        </p>
      )}
      {c.status === 'fixed' && (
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

function DecisionLine({ model, item, entry }: { model: ReviewModel; item: Case; entry: ReviewCase }) {
  if (!entry.decision) return <p className="quiet">Not decided yet.</p>;
  const note = decisionNote(model, item.id, entry, (shot) => shotLabel(model, shot));
  const by = entry.decidedBy ? ` by ${entry.decidedBy}` : '';
  return (
    <p className={`cm-decision is-${entry.decision}`}>
      <span>
        {DECISION_LABEL[entry.decision][0]?.toUpperCase()}
        {DECISION_LABEL[entry.decision].slice(1)}
        {by}
        {entry.decidedAt && `, ${at(entry.decidedAt)}`}.
      </span>
      {note && <span className="cm-check"> {note}</span>}
    </p>
  );
}

/** The comments panel (`t`): the case's decision and every comment in the order made,
    numbered as their pins are, with Resolve and Reopen on fixed ones. */
export function CommentsPanel(
  props: {
    model: ReviewModel;
    item: Case;
    entry: ReviewCase;
    shot: Shot | undefined;
    onNew: () => void;
    onClose: () => void;
  } & Actions,
) {
  const { model, item, entry, shot, onNew, onClose, ...actions } = props;
  return (
    <section className="rv-comments" aria-labelledby="comments-title">
      <div className="queue-head">
        <h2 id="comments-title">Comments on {item.title}</h2>
        <button type="button" className="btn" onClick={onNew} {...tip('New comment (c)')} disabled={!shot}>
          New comment
        </button>
        <button type="button" className="btn ghost" onClick={onClose} {...tip('Close (t or Escape)')}>
          Close
        </button>
      </div>
      <DecisionLine model={model} item={item} entry={entry} />
      {entry.comments.length === 0 ? (
        <p className="quiet">No comments yet. Click the screenshot to pin one, or press c.</p>
      ) : (
        <ol className="cm-list">
          {entry.comments.map((c, i) => (
            <CommentItem key={c.id} model={model} comment={c} n={i + 1} current={shot} {...actions} />
          ))}
        </ol>
      )}
    </section>
  );
}
