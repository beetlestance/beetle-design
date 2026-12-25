/* Approve while comments are open asks first: they stay open. */
import { useId, useRef } from 'react';
import { Dialog } from './Dialog.js';

export function ApproveDialog(props: {
  open: number;
  onApprove: () => void;
  onCancel: () => void;
  returnFocus: () => HTMLElement | null;
}) {
  const { open, onApprove, onCancel, returnFocus } = props;
  const titleId = useId();
  const bodyId = useId();
  const approve = useRef<HTMLButtonElement>(null);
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
        <h2 id={titleId}>{`Approve with ${open} open ${open === 1 ? 'comment' : 'comments'}?`}</h2>
        <button type="button" className="icon-btn panel-x" aria-label="Close" onClick={onCancel}>
          ×
        </button>
      </div>
      <div id={bodyId} className="dialog-body">
        <p>{open === 1 ? 'The comment stays open.' : 'The comments stay open.'}</p>
      </div>
      <div className="dialog-foot">
        <button type="button" className="btn ghost" onClick={onCancel}>
          Cancel
        </button>
        <button ref={approve} type="button" className="btn" onClick={onApprove}>
          Approve
        </button>
      </div>
    </Dialog>
  );
}
