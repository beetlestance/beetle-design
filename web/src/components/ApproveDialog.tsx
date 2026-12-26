/* What Approve asks first: comments that are open stay open, and a component or page that alone
   changed some states is approved with them or by itself. */
import { useId, useRef } from 'react';
import { Dialog } from './Dialog.js';

/** The states approving would settle, and what they changed by. */
export interface Settles {
  title: string;
  count: number;
}

const statesSaid = (n: number) => (n === 1 ? '1 state' : `${n} states`);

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
  const comments = open === 1 ? 'comment' : 'comments';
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
        <h2 id={titleId}>{settles ? `Approve ${settles.title}` : `Approve with ${open} open ${comments}?`}</h2>
        <button type="button" className="icon-btn panel-x" aria-label="Close" onClick={onCancel}>
          ×
        </button>
      </div>
      <div id={bodyId} className="dialog-body">
        {settles && (
          <p>{`${statesSaid(settles.count)} ${settles.count === 1 ? 'looks' : 'look'} different only because of it.`}</p>
        )}
        {open > 0 && <p>{open === 1 ? 'The comment stays open.' : 'The comments stay open.'}</p>}
      </div>
      <div className="dialog-foot">
        <button type="button" className="btn ghost" onClick={onCancel}>
          Cancel
        </button>
        {settles && (
          <button type="button" className="btn ghost" onClick={() => onApprove(true)}>
            {`Only ${settles.title}`}
          </button>
        )}
        <button ref={approve} type="button" className="btn" onClick={() => onApprove()}>
          {settles ? `${settles.title} and ${statesSaid(settles.count)}` : 'Approve'}
        </button>
      </div>
    </Dialog>
  );
}
