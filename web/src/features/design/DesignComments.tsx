/* The comments panel of a design's Review (`t`): the screen's status and why, its comments numbered
   as their pins are, those whose element is gone, and the way to the other screens'. */
import { tip } from '../../components/HoverLabel.js';
import { approvalLine } from './decision.js';
import { DesignCommentItem } from './DesignCommentItem.js';
import { useChangedSince } from './handoff/data.js';
import { someOf } from './handoff/words.js';
import { isUnfixed } from './places.js';
import type { Reviewing } from './useReviewing.js';
import type { ReadyWorkspace } from './workspace.js';

interface PanelProps {
  workspace: ReadyWorkspace;
  reviewing: Reviewing;
}

function Approval({ workspace, reviewing }: PanelProps) {
  const { decision, people, readOnly } = reviewing;
  const changed = useChangedSince(workspace.project, workspace.version, decision);
  if (!decision) return null;
  return (
    <p className="cm-decision is-approved">
      <span className="cm-dot" aria-hidden="true" />
      <span>
        {approvalLine(decision, workspace.answer.versions, people)}
        {changed && (
          <span className="ho-since">
            Changed since: {someOf(changed)}.{!readOnly && ' Approve again to hand it off.'}
          </span>
        )}
      </span>
      {!readOnly && (
        <button type="button" className="btn ghost" disabled={reviewing.writes.saving} onClick={reviewing.undo}>
          Undo
        </button>
      )}
    </p>
  );
}

const counted = (n: number, one: string) => `${n} ${one}${n === 1 ? '' : 's'}`;

function ScreenStatus(props: PanelProps) {
  const { reviewing } = props;
  const { status, mine, earlier } = reviewing;
  if (status === 'approved') return <Approval {...props} />;
  const here = [...mine, ...earlier].map((p) => p.comment);
  const said = {
    changes: `Changes requested · ${counted(here.filter(isUnfixed).length, 'open comment')}`,
    fixed: `Fixed, check it · ${here.filter((c) => c.status === 'fixed').length} to check`,
    undecided: 'Not decided yet.',
  }[status];
  return (
    <p className={`cm-decision is-${status}`}>
      <span className="cm-dot" aria-hidden="true" />
      <span>{said}</span>
    </p>
  );
}

/** Where the other screens' comments start: an open one if there is one. */
function Others({ reviewing }: { reviewing: Reviewing }) {
  const { others } = reviewing;
  const first = others.find((p) => isUnfixed(p.comment)) ?? others[0];
  if (!first) return null;
  return (
    <button type="button" className="btn ghost dz-others" onClick={() => reviewing.select(first)}>
      {others.length} on other screens
    </button>
  );
}

/** Comments on parts of this screen that are gone: no pin, so folded under the list. */
function Earlier({ workspace, reviewing }: PanelProps) {
  const { earlier, selected } = reviewing;
  if (earlier.length === 0) return null;
  return (
    <details className="cm-earlier" open={earlier.some((p) => p.comment.id === selected) || undefined}>
      <summary>{earlier.length} from earlier versions, on parts that are gone</summary>
      <ul className="cm-list">
        {earlier.map((placed) => (
          <DesignCommentItem key={placed.comment.id} {...{ workspace, placed, reviewing }} />
        ))}
      </ul>
    </details>
  );
}

function List({ workspace, reviewing }: PanelProps) {
  const { mine, earlier, readOnly, failed } = reviewing;
  if (failed)
    return (
      <p className="empty-note" role="alert">
        The comments could not be read.
      </p>
    );
  if (mine.length === 0)
    return earlier.length > 0 ? null : (
      <p className="empty-note">
        {readOnly ? 'No comments on this screen.' : 'No comments on this screen. Press an element to pin one.'}
      </p>
    );
  return (
    <ol className="cm-list">
      {mine.map((placed, i) => (
        <DesignCommentItem key={placed.comment.id} {...{ workspace, placed, reviewing }} n={i + 1} />
      ))}
    </ol>
  );
}

export function DesignComments(
  props: PanelProps & {
    /** Said under the head in place of the screen's status: whose comments these are. */
    on?: string | undefined;
  },
) {
  const { workspace, reviewing, on } = props;
  const { writes, writing } = reviewing;
  const n = reviewing.mine.length;
  return (
    <section className="rv-comments dz-comments" aria-label="Comments">
      <div className="thread-head">
        <h2>{n > 0 ? `Comments · ${n}` : 'Comments'}</h2>
        {reviewing.pin && (
          <button type="button" className="btn ghost" onClick={reviewing.newComment} {...tip('New comment (c)')}>
            New comment
          </button>
        )}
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
      {on !== undefined && <p className="quiet">{on}</p>}
      {/* A direction takes no decision. */}
      {on === undefined && !workspace.direction && <ScreenStatus {...{ workspace, reviewing }} />}
      {writes.error && !writing.draft && (
        <p className="cm-check" role="alert">
          {writes.error.message}
        </p>
      )}
      <List {...{ workspace, reviewing }} />
      <Earlier {...{ workspace, reviewing }} />
      <Others reviewing={reviewing} />
    </section>
  );
}
