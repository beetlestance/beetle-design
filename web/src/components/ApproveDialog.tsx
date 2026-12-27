/* What Approve asks first: comments that are open stay open, and a component or page whose approval
   settles some states is approved with them or by itself. */
import { useId, useRef } from 'react';
import { Dialog } from './Dialog.js';

/** The states approving would settle, `count` that only it changed, and those that would still wait. */
export interface Settles {
  title: string;
  count: number;
  also?: { count: number; on: string } | undefined;
  /** States of screens that draw it where something else changed too, and what that is. Each gets an
      approval of its own. */
  mixed?: { count: number; beside: string } | undefined;
  /** It is approved already: only the states are asked about. */
  approved?: boolean;
  /** They are all the states of one screen that wait, whatever changed. */
  ofScreen?: boolean;
}

const statesSaid = (n: number) => (n === 1 ? '1 state' : `${n} states`);

/** The states approving takes along. */
export const settledCount = ({ count, mixed }: Settles) => count + (mixed?.count ?? 0);

function mixedSaid({ title, mixed }: Settles) {
  if (!mixed) return undefined;
  const { count, beside } = mixed;
  const one = count === 1;
  const waits = `${statesSaid(count)} on screens that use ${title} ${one ? 'waits' : 'wait'} for approval.`;
  return beside ? `${waits} Also changed there: ${beside}.` : waits;
}

function settledSaid({ count, also }: Settles) {
  if (count === 0) return undefined;
  const settled = `${statesSaid(count)} ${count === 1 ? 'looks' : 'look'} different only because of it.`;
  return also ? `${settled} ${also.count} more also ${also.count === 1 ? 'needs' : 'need'} ${also.on}.` : settled;
}

/** The heading, the lines under it and the button that approves. */
function wordsOf(open: number, settles: Settles | undefined) {
  if (!settles) return { heading: `Approve with ${open} open ${open === 1 ? 'comment' : 'comments'}?`, go: 'Approve' };
  const states = statesSaid(settledCount(settles));
  const lines = [settledSaid(settles), mixedSaid(settles)].filter((line) => line !== undefined);
  if (settles.ofScreen) return { heading: `Approve ${states} of ${settles.title}?`, go: `Approve ${states}` };
  if (settles.approved) return { heading: `Approve ${states}`, lines, go: `Approve ${states}` };
  const only = `Only ${settles.title}`;
  return { heading: `Approve ${settles.title}`, lines, only, go: `${settles.title} and ${states}` };
}

export function ApproveDialog(props: {
  open: number;
  settles?: Settles | undefined;
  /** `alone` approves without the states. */
  onApprove: (alone?: boolean) => void;
  onCancel: () => void;
  returnFocus: () => HTMLElement | null;
}) {
  const { open, settles, onApprove, onCancel, returnFocus } = props;
  const titleId = useId();
  const bodyId = useId();
  const approve = useRef<HTMLButtonElement>(null);
  const { heading, lines, only, go } = wordsOf(open, settles);
  return (
    <Dialog
      className="is-approve"
      labelledBy={titleId}
      describedBy={bodyId}
      canClose
      onClose={onCancel}
      initialFocus={approve}
      returnFocus={returnFocus}
    >
      <div className="sheet-head">
        <h2 id={titleId}>{heading}</h2>
        <button type="button" className="icon-btn panel-x" aria-label="Close" onClick={onCancel}>
          ×
        </button>
      </div>
      <div id={bodyId} className="dialog-body">
        {lines?.map((line) => (
          <p key={line}>{line}</p>
        ))}
        {open > 0 && <p>{open === 1 ? 'The comment stays open.' : 'The comments stay open.'}</p>}
      </div>
      <div className="dialog-foot">
        <button type="button" className="btn ghost" onClick={onCancel}>
          Cancel
        </button>
        {only !== undefined && (
          <button type="button" className="btn ghost" onClick={() => onApprove(true)}>
            {only}
          </button>
        )}
        <button ref={approve} type="button" className="btn" onClick={() => onApprove()}>
          {go}
        </button>
      </div>
    </Dialog>
  );
}
