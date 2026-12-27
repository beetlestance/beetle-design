/* The comments panel of a design's Review (`t`): the state's status and why, its comments numbered
   as their pins are, and those whose element is gone. */
import { ApproveFoot, ApprovingContext } from '../../components/ApproveFoot.js';
import { KeepPictures } from '../../components/AsItWas.js';
import { useContext, useState, type ReactNode } from 'react';
import { Fold, ResolvedFold } from '../../components/Fold.js';
import { tip } from '../../components/HoverLabel.js';
import { useChangedHere } from './changed/context.js';
import type { Verdict } from './changed/useChanged.js';
import { labelOfId } from './versions.js';
import { approvalLine } from './decision.js';
import { DesignCommentItem } from './DesignCommentItem.js';
import { useChangedSince } from './handoff/data.js';
import { someOf } from './handoff/words.js';
import { isResolved, isUnfixed, type Placed } from './places.js';
import { unresolvedHere, type Reviewing } from './useReviewing.js';
import { useQueryChange } from './view.js';
import type { Whole } from './useScope.js';
import type { ReadyWorkspace } from './workspace.js';
import { Message } from '../../components/Message.js';
import { PressToComment } from '../../components/PressToComment.js';
import { Standing, StandingLine } from '../../components/StandingLine.js';

interface PanelProps {
  workspace: ReadyWorkspace;
  reviewing: Reviewing;
}

/** What made an approval stop holding. */
function Since({ changed, readOnly, unread }: { changed: string[] | undefined; readOnly: boolean; unread: boolean }) {
  const files = changed?.length ? `Changed since: ${someOf(changed)}.` : 'Changed since approval.';
  return (
    <span className="ho-since">
      {unread ? 'Could not be compared with the version it was approved at.' : files}
      {!readOnly && ' Approve again to hand it off.'}
    </span>
  );
}

/** An approval made at another version than the one on screen: it holds here, or it did not carry. */
function Approval({ workspace, reviewing, holds, unread = false }: PanelProps & { holds: boolean; unread?: boolean }) {
  const { decision, people, readOnly } = reviewing;
  const changed = useChangedSince(workspace.project, workspace.version, holds ? undefined : decision);
  if (!decision) return null;
  const { versions } = workspace.answer;
  const before = versions.find((v) => v.id === decision.version);
  const unchanged = holds && before !== undefined && before.seq < workspace.version.seq;
  return (
    <p className={holds ? 'cm-decision is-approved' : 'cm-decision'}>
      <span className="cm-dot" aria-hidden="true" />
      <span>
        {approvalLine(decision, versions, people, unchanged)}
        {!holds && <Since changed={changed} readOnly={readOnly} unread={unread} />}
      </span>
      {!readOnly && (
        <button type="button" className="btn ghost" disabled={reviewing.writes.saving} onClick={reviewing.undo}>
          Undo
        </button>
      )}
    </p>
  );
}

/** An approval that holds: what has changed the state since, and, for a Viewer, who approved it,
    which the foot says to everyone else. */
function Holds(props: PanelProps) {
  const { settled, readOnly } = props.reviewing;
  return (
    <>
      {settled && <StandingLine status="approved">{`Approved, ${settled}.`}</StandingLine>}
      {readOnly && <Approval {...props} holds />}
    </>
  );
}

/** An earlier approval that the installation does not yet hold here, while nothing says it is not
    to: what is being done about it. */
function Pending({ workspace, reviewing, verdict }: PanelProps & { verdict: Verdict }) {
  const { versions } = workspace.answer;
  const at = labelOfId(versions, reviewing.decision?.version ?? '');
  // A Viewer's comparisons stay in their browser.
  const waits = verdict === 'same' && reviewing.readOnly;
  const now = labelOfId(versions, workspace.version.id);
  return (
    <StandingLine status="undecided">
      {waits ? `Approved at ${at}, not yet compared by a reviewer` : `Approved at ${at}, comparing with ${now}`}
    </StandingLine>
  );
}

function StateStatus(props: PanelProps) {
  const { reviewing } = props;
  const { status, said, decision, place } = reviewing;
  const { approvals } = useChangedHere();
  if (status === 'approved') return <Holds {...props} />;
  const here = said.map((p) => p.comment);
  const n = here.filter(status === 'fixed' ? (c) => c.status === 'fixed' : isUnfixed).length;
  const line = (
    <StandingLine status={status}>
      <Standing status={status} n={n} />
    </StandingLine>
  );
  if (!reviewing.lapsed || !decision) return line;
  const verdict = approvals.get(place) ?? 'differs';
  return (
    <>
      {verdict === 'differs' || verdict === 'unread' ? (
        <Approval {...props} holds={false} unread={verdict === 'unread'} />
      ) : (
        <Pending {...props} verdict={verdict} />
      )}
      {status !== 'undecided' && line}
    </>
  );
}

/** A draft or an older version, said over the comments as well as at the Approve it turns off. */
const ClosedLine = ({ why }: { why: string }) => (
  <StandingLine status="undecided" closed>
    {why}
  </StandingLine>
);

/** Where a Stylesheet page stands until it is approved, which the foot says. */
function PageStatus({ reviewing }: { reviewing: Reviewing }) {
  const approving = useContext(ApprovingContext);
  if (!approving || approving.approved) return null;
  const comments = reviewing.mine.map((p) => p.comment);
  const open = comments.filter(isUnfixed).length;
  const fixed = comments.filter((c) => c.status === 'fixed').length;
  const status = open > 0 ? 'changes' : fixed > 0 ? 'fixed' : 'undecided';
  return (
    <StandingLine status={status}>
      <Standing status={status} n={open || fixed} />
    </StandingLine>
  );
}

/** The line over the comments: of a state or a screen, or of a Stylesheet page. */
function Stands({ component, ...props }: PanelProps & { component: Alone; whole: Whole | undefined }) {
  if (component === 'page') return <PageStatus reviewing={props.reviewing} />;
  return component ? null : <Decided {...props} />;
}

/** Where the state stands, and why it takes no decision. A variant takes none. */
function Decided({ workspace, reviewing, whole }: PanelProps & { whole: Whole | undefined }) {
  return (
    <>
      {reviewing.closed && <ClosedLine why={reviewing.closed} />}
      {whole && whole.status !== 'approved' && (
        <StandingLine status={whole.status}>
          <Standing status={whole.status} n={whole.waits} />
        </StandingLine>
      )}
      {!whole && !workspace.direction && !reviewing.failed && <StateStatus {...{ workspace, reviewing }} />}
    </>
  );
}

/** A comment, its pin's number and, in a whole screen's list, its state. */
interface Listed {
  placed: Placed;
  n: number | undefined;
  state?: string;
}

/** The state's comments, or the whole screen's, in three parts, numbered as their pins are: those to deal with, those of
    them on parts that are gone, and the resolved ones. */
function parted({ mine, earlier }: Reviewing, whole: Pick<Whole, 'items'> | undefined) {
  const here: Listed[] = [
    ...mine.map((placed, i) => ({ placed, n: i + 1 })),
    ...earlier.map((placed) => ({ placed, n: undefined })),
  ];
  const all = whole?.items ?? here;
  const left = all.filter(({ placed }) => !isResolved(placed));
  return {
    open: left.filter(({ placed }) => !placed.lacks),
    earlier: left.filter(({ placed }) => placed.lacks),
    resolved: all.filter(({ placed }) => isResolved(placed)),
  };
}

type Part = Listed[];

function Items({ list, workspace, reviewing }: PanelProps & { list: Part }) {
  return (
    <ol className="cm-list">
      {list.map(({ placed, n, state }) => (
        <DesignCommentItem
          key={placed.comment.id}
          {...{ workspace, placed, reviewing }}
          {...(n !== undefined && { n })}
          {...(state !== undefined && { state })}
        />
      ))}
    </ol>
  );
}

/** Comments on parts of this state that are gone: no pin, so folded under the list. */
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

/** What is on the stage when it is not a screen. */
type Alone = boolean | 'sheet' | 'page' | 'absent' | 'screen';

const CALLED = { sheet: 'sheet', page: 'page', absent: 'screen', screen: 'screen' } as const;

function Nothing(props: { reviewing: Reviewing; all: number; said: boolean; on: Alone }) {
  const { reviewing, all, said, on } = props;
  // Two versions side by side are only looked at, and a case the design lacks has no page, so there
  // is nothing to press.
  const [params] = useQueryChange();
  const looking = reviewing.readOnly || params.has('against') || on === 'absent';
  // With resolved ones only, their fold says it.
  if (all > 0) return null;
  // Where the panel says it under the list, it is not said twice.
  if (said && !looking) return null;
  // How to start one stands where the first would.
  if (!looking) return <PressToComment />;
  return (
    <Message small>
      <p>{`No comments on this ${typeof on === 'string' ? CALLED[on] : on ? 'component' : 'state'}.`}</p>
    </Message>
  );
}

function List(props: PanelProps & { said: boolean; component: Alone; whole: Pick<Whole, 'items'> | undefined }) {
  const { reviewing, said, component, whole } = props;
  if (reviewing.failed)
    return (
      <>
        <p className="cm-check" role="alert">
          The comments could not be read.
        </p>
        <button type="button" className="btn ghost dz-others" onClick={reviewing.reload}>
          Retry
        </button>
      </>
    );
  const { open, earlier, resolved } = parted(reviewing, whole);
  return (
    <>
      {open.length > 0 && <Items {...props} list={open} />}
      {open.length + earlier.length === 0 && (
        <Nothing reviewing={reviewing} all={resolved.length} said={said} on={whole ? 'screen' : component} />
      )}
      <Earlier {...props} list={earlier} />
      <ResolvedFold ids={resolved.map(({ placed }) => placed.comment.id)} selected={reviewing.selected}>
        <Items {...props} list={resolved} />
      </ResolvedFold>
    </>
  );
}

/** The design's part of Review's Comments tab while the two are compared: the comments of the state on
    view, or of the whole screen, under their heading, and nothing where there is none. */
export function DesignPart({ workspace, reviewing, whole }: PanelProps & { whole?: Pick<Whole, 'items'> | undefined }) {
  const { open, earlier, resolved } = parted(reviewing, whole);
  const { writes, writing, failed } = reviewing;
  if (!failed && open.length + earlier.length + resolved.length === 0) return null;
  return (
    <>
      <h3>Design</h3>
      {writes.error && !writing.draft && (
        <p className="cm-check" role="alert">
          {writes.error.message}
        </p>
      )}
      <KeepPictures>
        <List {...{ workspace, reviewing, whole }} said={false} component={false} />
      </KeepPictures>
    </>
  );
}

/** How a comment is started while variants are compared. */
const HowTo = ({ name, alone }: { name: string; alone: boolean }) =>
  alone ? (
    <PressToComment />
  ) : (
    <Message small>
      <p>{`Open ${name} to comment, or press c.`}</p>
    </Message>
  );

export function DesignComments(
  props: PanelProps & {
    /** The whole screen's comments, while the panel is about the screen. */
    whole?: Whole | undefined;
    /** Under the tabs: whether the panel is about the screen or the state. */
    scope?: ReactNode;
    /** In place of the title: the panel's tabs. */
    tabs?: ReactNode;
    /** Comparing variants: whose comments these are, and of which screen. */
    variant?: { name: string; screen: string; alone: boolean } | undefined;
    /** A component or a Stylesheet page is on the stage: no state is, and its approval is the
        foot's. */
    component?: Alone;
  },
) {
  const { workspace, reviewing, whole, tabs, variant, component = false } = props;
  const { writes, writing } = reviewing;
  const n = unresolvedHere(reviewing);
  return (
    <section className="rv-comments dz-comments" aria-label="Comments">
      <div className="thread-head">
        {tabs ?? <h2>{n > 0 ? `Comments · ${n}` : 'Comments'}</h2>}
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
      {props.scope}
      {variant && (
        <p className="vr-who">
          <b>
            {variant.name} · {variant.screen}
          </b>
        </p>
      )}
      <Stands {...{ workspace, reviewing, whole, component }} />
      {writes.error && !writing.draft && (
        <p className="cm-check" role="alert">
          {writes.error.message}
        </p>
      )}
      <KeepPictures>
        <List {...{ workspace, reviewing, whole }} said={variant !== undefined} component={component} />
      </KeepPictures>
      {variant && reviewing.pin && <HowTo {...variant} />}
      <ApproveFoot />
    </section>
  );
}
