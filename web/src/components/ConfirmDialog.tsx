import { useId, useRef, type ReactNode } from 'react';
import { Dialog } from './Dialog.js';

interface ConfirmDialogProps {
  title: string;
  children: ReactNode;
  /** The confirming button's label, and its label while the action runs. */
  confirm: string;
  busyLabel: string;
  busy: boolean;
  /** Why the action failed, said as an alert inside the dialog. */
  problem?: string | undefined;
  onConfirm: () => void;
  onCancel: () => void;
  /** Where focus goes on close: the element that opened the dialog while it is still there. */
  returnFocus: () => HTMLElement | null;
}

/** A modal confirmation: focus starts on Cancel and stays inside, Escape cancels (not while the
    action runs), and closing returns focus to the element that opened it. */
export function ConfirmDialog(props: ConfirmDialogProps) {
  const titleId = useId();
  const bodyId = useId();
  const cancel = useRef<HTMLButtonElement>(null);
  return (
    <Dialog
      className="is-confirm"
      labelledBy={titleId}
      describedBy={bodyId}
      canClose={!props.busy}
      onClose={props.onCancel}
      initialFocus={cancel}
      returnFocus={props.returnFocus}
    >
      <h2 id={titleId}>{props.title}</h2>
      <div id={bodyId} className="dialog-body">
        {props.children}
      </div>
      {props.problem && (
        <p className="up-problem" role="alert">
          {props.problem}
        </p>
      )}
      <div className="dialog-foot">
        {/* aria-disabled, not disabled, while the action runs: focus must not drop out of the dialog. */}
        <button
          ref={cancel}
          type="button"
          className="btn ghost"
          aria-disabled={props.busy}
          onClick={() => !props.busy && props.onCancel()}
        >
          Cancel
        </button>
        <button
          type="button"
          className="btn danger"
          aria-disabled={props.busy}
          onClick={() => !props.busy && props.onConfirm()}
        >
          {props.busy ? props.busyLabel : props.confirm}
        </button>
      </div>
    </Dialog>
  );
}
