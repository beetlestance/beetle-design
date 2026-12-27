/* The Comments tab of Review's right panel. */
import { ApproveFoot } from '../../components/ApproveFoot.js';
import { KeepPictures } from '../../components/AsItWas.js';
import { useState, type ReactNode } from 'react';
import { personOf, type People } from '../../app/people.js';
import { Fold, ResolvedFold } from '../../components/Fold.js';
import { tip } from '../../components/HoverLabel.js';
import { Icon } from '../../components/Icon.js';
import { PressToComment } from '../../components/PressToComment.js';
import { PanelTabs } from '../design/PanelTabs.js';
import type { DesignCount } from './against/useDesignCounts.js';
import { at, CommentItem, type Actions } from './CommentItem.js';
import type { Case, ReviewModel, Shot } from './model.js';
import { isOpen, type ReviewCase, type ReviewComment, type Status } from './reviewState.js';
import type { ScreenComment, WholeScreen } from './useScreenScope.js';
import { Message } from '../../components/Message.js';
import { StandingLine } from '../../components/StandingLine.js';
import { standingSaid } from '../../components/words.js';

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
function StatusLine(props: StatusProps & { readOnly: boolean }) {
  const { status, readOnly } = props;
  // Who approved and when is at the panel's foot, which a Viewer does not have.
  if (status === 'approved' && !readOnly) return null;
  return (
    <StandingLine status={status}>
      <span>
        {said(props)}
        {readOnly && earlier(props) && `.${earlier(props)}`}
      </span>
    </StandingLine>
  );
}

/** `of`: what differs for a comment of another state, in a whole screen's list. */
type Numbered = { comment: ReviewComment; n: number; of?: Partial<Each> & { state: string } };
type Each = Omit<Parameters<typeof CommentItem>[0], 'comment' | 'n'>;

function Items({ list, ...each }: { list: Numbered[] } & Each) {
  return (
    <ol className="cm-list">
      {list.map(({ comment, n, of }) => (
        <CommentItem key={comment.id} {...each} {...of} comment={comment} n={n} />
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

/** What stands where there are no comments: how to make the first. */
const None = ({ readOnly }: { readOnly: boolean }) =>
  readOnly ? (
    <Message small>
      <p>No comments yet.</p>
    </Message>
  ) : (
    <PressToComment />
  );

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
      {open.length === 0 && (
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

interface HeadProps {
  onFindings: () => void;
  onExport: () => void;
  onClose: () => void;
}

function PanelHead(props: { comments: number; findings: number } & HeadProps) {
  const { comments, findings, onFindings, onExport, onClose } = props;
  return (
    <div className="thread-head">
      <PanelTabs tab="comments" comments={comments} findings={findings} onTab={onFindings} />
      <button
        type="button"
        className="icon-btn panel-x"
        aria-label="Export comments"
        onClick={onExport}
        {...tip('Export comments (e)')}
      >
        <Icon name="export" />
      </button>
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

/** While comparing with the design: its comments on the state, and where they are listed. */
export interface DesignBeside {
  count: DesignCount;
  /** Takes the place that DesignTalking fills. */
  list: (element: HTMLElement | null) => void;
}

/** The design's comments, over the implementation's. */
const DesignSlot = ({ design }: { design: DesignBeside | undefined }) =>
  design && <div ref={design.list} className="cm-side" />;

/** The panel of a state no case implements: nothing to approve, and only the design's comments. */
export function NoCommentsPanel(
  props: { title: string; design: DesignBeside | undefined; scope: ReactNode } & Omit<HeadProps, 'onFindings'>,
) {
  const { title, design, scope, ...head } = props;
  return (
    <section className="rv-comments" aria-label={`Comments on ${title}`}>
      {scope}
      <PanelHead {...head} comments={design?.count.left ?? 0} findings={0} onFindings={() => undefined} />
      <DesignSlot design={design} />
      {!design?.count.all && (
        <Message small>
          <p>No comments on this screen state.</p>
        </Message>
      )}
    </section>
  );
}

/** The review could not be read, so there is nothing to list. */
const Unread = ({ onRetry }: { onRetry: () => void }) => (
  <Message
    small
    role="alert"
    actions={
      <button type="button" className="btn ghost" onClick={onRetry}>
        Retry
      </button>
    }
  >
    <p>The comments could not be read.</p>
  </Message>
);

/** The implementation's comments under where it stands; its heading only beside the design's. */
function Own({ status, design, numbered, children }: OwnProps) {
  if (numbered.length > 0)
    return (
      <>
        {design && <h3 className="cm-sidehead">Implementation</h3>}
        {status}
        {children}
      </>
    );
  return (
    <>
      {status}
      {!design?.count.all && children}
    </>
  );
}

interface OwnProps {
  status: ReactNode;
  design: DesignBeside | undefined;
  numbered: Numbered[];
  children: ReactNode;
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
    design: DesignBeside | undefined;
    /** Screen or State, over the tabs. */
    scope: ReactNode;
    /** Reads the review again; set while it could not be read. */
    onRetry: (() => void) | undefined;
  } & HeadProps &
    Actions,
) {
  const { model, item, entry, status, people, shot, design, scope, onRetry, ...rest } = props;
  const { onFindings, onExport, onClose, ...actions } = rest;
  const numbered = entry.comments.map((comment, i) => ({ comment, n: i + 1 }));
  const each = { model, current: shot, people, caseId: item.id, ...actions };
  return (
    <section className="rv-comments" aria-label={`Comments on ${item.title}`}>
      {scope}
      <PanelHead
        comments={entry.comments.filter((c) => c.status !== 'resolved').length + (design?.count.left ?? 0)}
        findings={model.problemsOf(item.id).findings.length}
        {...{ onFindings, onExport, onClose }}
      />
      <DesignSlot design={design} />
      {onRetry ? (
        <Unread onRetry={onRetry} />
      ) : (
        <Own
          design={design}
          numbered={numbered}
          status={<StatusLine {...{ entry, status, people }} readOnly={actions.readOnly} />}
        >
          <KeepPictures>
            {numbered.length === 0 ? <None readOnly={actions.readOnly} /> : <List {...each} numbered={numbered} />}
          </KeepPictures>
        </Own>
      )}
      <ApproveFoot />
    </section>
  );
}

/** The Comments tab about the whole screen: where it stands, and every state's comments, each saying
    its state. `actionsOf` acts on the case a comment is on. */
export function ScreenCommentsPanel(
  props: {
    model: ReviewModel;
    whole: WholeScreen;
    actionsOf: (caseId: string) => Actions;
    /** The case on view, whose actions are the list's own. */
    caseId: string;
    shot: Shot | undefined;
    people?: People | undefined;
    design: DesignBeside | undefined;
    scope: ReactNode;
    onRetry: (() => void) | undefined;
  } & HeadProps,
) {
  const { model, whole, actionsOf, caseId, shot, people, design, scope, onRetry, ...head } = props;
  const actions = actionsOf(caseId);
  const numbered = whole.comments.map(({ comment, n, caseId: of, state }: ScreenComment) => ({
    comment,
    n,
    of: { ...actionsOf(of), caseId: of, state },
  }));
  const each = { model, current: shot, people, caseId, ...actions };
  return (
    <section className="rv-comments" aria-label={`Comments on ${whole.title}`}>
      {scope}
      <PanelHead
        comments={whole.counts.comments + (design?.count.left ?? 0)}
        findings={whole.counts.findings}
        {...head}
      />
      <DesignSlot design={design} />
      {onRetry ? (
        <Unread onRetry={onRetry} />
      ) : (
        <Own
          design={design}
          numbered={numbered}
          status={whole.status !== 'approved' && <StandingLine status={whole.status}>{whole.said}</StandingLine>}
        >
          <KeepPictures>
            {numbered.length === 0 ? <None readOnly={actions.readOnly} /> : <List {...each} numbered={numbered} />}
          </KeepPictures>
        </Own>
      )}
      <ApproveFoot />
    </section>
  );
}
