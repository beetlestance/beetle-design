import { useEffect, useId, useRef, type KeyboardEvent, type ReactNode } from 'react';

const focusable = 'button:not([disabled]), [href], input:not([disabled]), [tabindex]:not([tabindex="-1"])';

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

/** Keeps Tab and Shift+Tab inside the dialog. */
function trapTab(event: KeyboardEvent<HTMLDivElement>) {
  const items = [...event.currentTarget.querySelectorAll<HTMLElement>(focusable)];
  const first = items[0];
  const last = items[items.length - 1];
  if (!first || !last) return event.preventDefault();
  if (event.shiftKey && document.activeElement === first) {
    event.preventDefault();
    last.focus();
  } else if (!event.shiftKey && document.activeElement === last) {
    event.preventDefault();
    first.focus();
  }
}

/** On close, focus goes where `target` says: the element that opened the dialog, or another if that
    is gone. Asked in the next task, once the page has rendered what closing the dialog changed. */
function useReturnFocus(target: () => HTMLElement | null) {
  const latest = useRef(target);
  latest.current = target;
  useEffect(
    () => () => {
      setTimeout(() => {
        const element = latest.current();
        if (element && !element.hasAttribute('tabindex') && !element.matches(focusable)) element.tabIndex = -1;
        element?.focus();
      }, 0);
    },
    [],
  );
}

/** A modal confirmation: focus starts on Cancel and stays inside, Escape cancels (not while the
    action runs), and closing returns focus to the element that opened it. */
export function ConfirmDialog(props: ConfirmDialogProps) {
  const titleId = useId();
  const bodyId = useId();
  const cancel = useRef<HTMLButtonElement>(null);
  useReturnFocus(props.returnFocus);
  useEffect(() => cancel.current?.focus(), []);
  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.key === 'Tab') trapTab(event);
    if (event.key === 'Escape' && !props.busy) {
      event.preventDefault();
      props.onCancel();
    }
  };
  return (
    <div className="dialog-scrim">
      {/* eslint-disable-next-line jsx-a11y-x/no-noninteractive-element-interactions -- Escape and Tab are handled for the whole dialog */}
      <div
        className="dialog"
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        aria-describedby={bodyId}
        onKeyDown={onKeyDown}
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
      </div>
    </div>
  );
}
