/* The foot of the right panel, on every tab: Approve, or who approved and when with Undo. The view
   says what there is to approve; without it (a Viewer, a direction) there is no foot.
   Styles: styles/comments.css. */
import { createContext, useContext, useId, type ReactNode } from 'react';
import { when } from '../features/home/when.js';
import { settledCount, type Settles } from './ApproveDialog.js';
import { tip } from './HoverLabel.js';
import { Icon } from './Icon.js';
import { StandingLine } from './StandingLine.js';

/** The flow being played, or the state on view, above the approval of an interaction. */
export interface FlowLine {
  /** "3 waiting in this flow", "This state changed since v5", or that it is approved. */
  said: string;
  /** What its button does; without it there is none. */
  act?: string | undefined;
  off: boolean;
  onAct?: (() => void) | undefined;
}

export interface Approving {
  flow?: FlowLine | undefined;
  /** The state on view, where it waits too: the approval below is then said to be the interaction's. */
  state?: FlowLine | undefined;
  /** Set once what is on view is approved. */
  approved?:
    | {
        by?: string | undefined;
        at?: string | undefined;
        /** The earlier version it was approved at, and that it holds here: "v1 · unchanged". */
        since?: string | undefined;
      }
    | undefined;
  /** Why it cannot be approved here: the button stays, off, with this said above it. */
  why?: string | undefined;
  /** Said above Approve, such as how the other side stands, or why a save failed. */
  said?: string[] | undefined;
  /** An approval that no longer holds (`EndedApproval`), marked as the standing line is. */
  standing?: ReactNode;
  /** Who approved and when, of an approval that no longer holds; directly above Approve. */
  before?: string | undefined;
  /** Said beside Approve, such as how much of a screen is approved. */
  beside?: string | undefined;
  /** The button's words where it approves more than what is on view. */
  label?: string | undefined;
  /** Said in place of who approved and when. */
  approvedAs?: string | undefined;
  /** What is on view is approved, and states of screens that use it are not. */
  waiting?: (Settles & { onAsk: () => void }) | undefined;
  /** Nothing to approve yet, or a save is on its way. */
  off?: boolean;
  onApprove: () => void;
  /** Left out where Undo would take back approvals made one at a time. */
  onUndo?: (() => void) | undefined;
}

export const ApprovingContext = createContext<Approving | undefined>(undefined);

/** "Approved" with its time beside it, and under them who approved and at which earlier version. */
const Approved = ({ by, at, since, own }: NonNullable<Approving['approved']> & { own: boolean }) => (
  <>
    <span className="ap-what">{own ? 'Approved' : 'Interaction approved'}</span>{' '}
    {at && <time dateTime={at}>{when.format(new Date(at))}</time>}
    {(by || since) && <span className="ap-by">{[by, since].filter(Boolean).join(' · ')}</span>}
  </>
);

function Approve({ why, off, label, before, onApprove }: Approving) {
  const disabled = off === true || why !== undefined;
  const reason = useId();
  return (
    <>
      {why !== undefined && (
        <p id={reason} className="ap-said is-why">
          {why}
        </p>
      )}
      {before !== undefined && <p className="ap-said ap-before">{before}</p>}
      {/* `aria-disabled` keeps it in the tab order, so that its reason can be read. */}
      <button
        type="button"
        className="btn ap-approve is-approve"
        aria-disabled={disabled}
        aria-describedby={why === undefined ? undefined : reason}
        {...(why === undefined && tip('Approve (a)'))}
        // A double press is one: the next state's Approve is under the pointer by then.
        onClick={(event) => !disabled && event.detail < 2 && onApprove()}
      >
        {!disabled && <Icon name="approve" />}
        {label ?? 'Approve'}
      </button>
    </>
  );
}

/** "180 states using it wait", and the button that asks about them. */
function Waiting({ onAsk, ...settles }: Settles & { onAsk: () => void }) {
  const count = settledCount(settles);
  const states = count === 1 ? '1 state' : `${count} states`;
  return (
    <p className="ap-approved">
      <span className="ap-who">{`${states} using it ${count === 1 ? 'waits' : 'wait'}`}</span>
      <button type="button" className="btn ghost" aria-label={`Approve ${states} using it`} onClick={onAsk}>
        Approve
      </button>
    </p>
  );
}

function Flow({ line }: { line: FlowLine | undefined }) {
  if (!line) return null;
  const { said, act, off, onAct } = line;
  return (
    <p className="ap-approved">
      <span className="ap-who" role="status">
        {said}
      </span>
      {act !== undefined && (
        <button type="button" className="btn ghost" aria-disabled={off} onClick={() => !off && onAct?.()}>
          {act}
        </button>
      )}
    </p>
  );
}

/** Lines stand above the button, which then has a row of its own. */
const hasLines = ({ flow, state, said, standing, waiting, approved, why, before }: Approving) =>
  Boolean(flow ?? state ?? said ?? standing ?? waiting) || (!approved && (why ?? before) !== undefined);

export function ApproveFoot() {
  const approving = useContext(ApprovingContext);
  if (!approving) return null;
  const { flow, state, approved, approvedAs, beside, said, standing, waiting, onUndo } = approving;
  return (
    <nav className={`ap-foot${hasLines(approving) ? ' has-said' : ''}`} aria-label="Review">
      {standing !== undefined && <StandingLine status="undecided">{standing}</StandingLine>}
      {said?.map((line) => (
        <p key={line} className="ap-said">
          {line}
        </p>
      ))}
      {waiting && <Waiting {...waiting} />}
      <Flow line={flow} />
      <Flow line={state} />
      {approved ? (
        <p className="ap-approved">
          <span className="ap-who is-approved">
            <span className="cm-dot" aria-hidden="true" />
            <span>{approvedAs ?? <Approved {...approved} own={state === undefined} />}</span>
          </span>
          {onUndo && (
            <button type="button" className="btn ghost" aria-label="Undo the approval" onClick={onUndo}>
              Undo
            </button>
          )}
        </p>
      ) : (
        <>
          {beside !== undefined && <p className="ap-said ap-beside">{beside}</p>}
          <Approve {...approving} />
        </>
      )}
    </nav>
  );
}
