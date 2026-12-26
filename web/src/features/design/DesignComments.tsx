/* The comments panel of a design's Review (`t`): the screen's status and why, its comments numbered
   as their pins are, and those whose element is gone. */
import { ApproveFoot } from '../../components/ApproveFoot.js';
import { useState, type ReactNode } from 'react';
import { Fold, ResolvedFold } from '../../components/Fold.js';
import { tip } from '../../components/HoverLabel.js';
import { approvalLine } from './decision.js';
import { DesignCommentItem } from './DesignCommentItem.js';
import { useChangedSince } from './handoff/data.js';
import { someOf } from './handoff/words.js';
import { isResolved, isUnfixed } from './places.js';
import { unresolvedHere, type Reviewing } from './useReviewing.js';
import type { ReadyWorkspace } from './workspace.js';
import { Message } from '../../components/Message.js';
import { PRESS_TO_COMMENT } from '../../components/words.js';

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
  // Approved at the version on view is said at the panel's foot; an earlier approval stays here.
  if (status === 'approved') return reviewing.approved ? null : <Approval {...props} />;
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

/** This screen's comments in three parts, numbered as their pins are: those to deal with, those of
    them on parts that are gone, and the resolved ones. */
function parted({ mine, earlier }: Reviewing) {
  const numbered = mine.map((placed, i) => ({ placed, n: i + 1 }));
  const gone = earlier.map((placed) => ({ placed, n: undefined }));
  return {
    open: numbered.filter(({ placed }) => !isResolved(placed)),
    earlier: gone.filter(({ placed }) => !isResolved(placed)),
    resolved: [...numbered, ...gone].filter(({ placed }) => isResolved(placed)),
  };
}

type Part = ReturnType<typeof parted>['resolved'];

function Items({ list, workspace, reviewing }: PanelProps & { list: Part }) {
  return (
    <ol className="cm-list">
      {list.map(({ placed, n }) => (
        <DesignCommentItem
          key={placed.comment.id}
          {...{ workspace, placed, reviewing }}
          {...(n !== undefined && { n })}
        />
      ))}
    </ol>
  );
}

/** Comments on parts of this screen that are gone: no pin, so folded under the list. */
function Earlier(props: PanelProps & { list: Part }) {
  const { list, reviewing } = props;
  const linked = list.some(({ placed }) => placed.comment.id === reviewing.selected);
  const [asked, setAsked] = useState(false);
  const open = asked || linked;
  if (list.length === 0) return null;
  return (
    <Fold
      label={`${list.length} from earlier versions, on parts that are gone`}
      open={open}
      onToggle={() => setAsked(!open)}
    >
      <Items {...props} />
    </Fold>
  );
}

function Nothing({ reviewing, all }: { reviewing: Reviewing; all: number }) {
  if (all > 0)
    return (
      <Message small>
        <p>No open comments.</p>
      </Message>
    );
  return (
    <Message small>
      <p>{reviewing.readOnly ? 'No comments on this screen.' : PRESS_TO_COMMENT}</p>
    </Message>
  );
}

function List(props: PanelProps) {
  const { reviewing } = props;
  if (reviewing.failed)
    return (
      <Message small role="alert">
        <p>The comments could not be read.</p>
      </Message>
    );
  const { open, earlier, resolved } = parted(reviewing);
  return (
    <>
      {open.length > 0 && <Items {...props} list={open} />}
      {open.length + earlier.length === 0 && <Nothing reviewing={reviewing} all={resolved.length} />}
      <Earlier {...props} list={earlier} />
      <ResolvedFold ids={resolved.map(({ placed }) => placed.comment.id)} selected={reviewing.selected}>
        <Items {...props} list={resolved} />
      </ResolvedFold>
    </>
  );
}

export function DesignComments(
  props: PanelProps & {
    /** Said under the head in place of the screen's status: whose comments these are. */
    on?: string | undefined;
    /** In place of the title: the panel's tabs. */
    tabs?: ReactNode;
  },
) {
  const { workspace, reviewing, on, tabs } = props;
  const { writes, writing } = reviewing;
  const n = unresolvedHere(reviewing);
  return (
    <section className="rv-comments dz-comments" aria-label="Comments">
      <div className="thread-head">
        {tabs ?? <h2>{n > 0 ? `Comments · ${n}` : 'Comments'}</h2>}
        {/* A direction's column has no key for a new comment, so it keeps the button. */}
        {on !== undefined && reviewing.pin && (
          <button
            type="button"
            className="btn ghost cm-new"
            aria-label="New comment"
            onClick={reviewing.newComment}
            {...tip('New comment (c)')}
          >
            New comment
          </button>
        )}
        <button
          type="button"
          className="icon-btn panel-x"
          aria-label="Close the panel"
          onClick={() => reviewing.setPanel('none')}
          {...tip('Close the panel (t)')}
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
      <ApproveFoot />
    </section>
  );
}
