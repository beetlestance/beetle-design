import { useId, type FormEvent, type ReactNode, type RefObject } from 'react';
import { Dialog } from './Dialog.js';
import { tip } from './HoverLabel.js';

interface Props {
  title: string;
  /** Left out where nothing can be done: the dialog says why, and only closes. */
  confirm?: string | undefined;
  busy: boolean;
  /** The fields are not filled in yet: nothing to confirm. */
  incomplete?: boolean;
  problem: string;
  /** A dialog of one short field. */
  small?: boolean;
  initialFocus: RefObject<HTMLElement | null>;
  returnFocus: () => HTMLElement | null;
  onSubmit: () => void;
  onClose: () => void;
  children: ReactNode;
}

function sheetOf({ small, confirm }: Props) {
  if (small) return 'ac-sheet is-small';
  return confirm === undefined ? 'ac-sheet is-blocked' : 'ac-sheet';
}

/** A dialog with fields: a title, the fields, why it was refused, Cancel and one
    confirming button. */
export function AccessSheet(props: Props) {
  const titleId = useId();
  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (!props.busy && !props.incomplete) props.onSubmit();
  };
  return (
    <Dialog
      labelledBy={titleId}
      className={sheetOf(props)}
      canClose={!props.busy}
      onClose={props.onClose}
      initialFocus={props.initialFocus}
      returnFocus={props.returnFocus}
    >
      <div className="sheet-head">
        <h2 id={titleId}>{props.title}</h2>
        <button
          type="button"
          className="icon-btn sheet-close"
          aria-label="Close"
          {...tip('Close (Escape)')}
          onClick={props.onClose}
        >
          <span aria-hidden="true">×</span>
        </button>
      </div>
      <form className="ac-form" onSubmit={submit}>
        {props.children}
        {props.problem && (
          <p className="up-problem" role="alert">
            {props.problem}
          </p>
        )}
        <div className="dialog-foot">
          <button type="button" className="btn ghost" onClick={() => !props.busy && props.onClose()}>
            {props.confirm === undefined ? 'Close' : 'Cancel'}
          </button>
          {props.confirm !== undefined && (
            <button type="submit" className="btn primary" aria-disabled={props.busy || !!props.incomplete}>
              {props.confirm}
            </button>
          )}
        </div>
      </form>
    </Dialog>
  );
}
