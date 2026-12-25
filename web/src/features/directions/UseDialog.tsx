/* "Make next version" of a direction: what it does, and why it could not be done. The head sent is the one the
   person was looking at when they pressed the button. */
import { useEffect, useId, useRef } from 'react';
import { DialogList } from '../../components/DialogList.js';
import { ApiError } from '../../app/api.js';
import { Dialog } from '../../components/Dialog.js';
import { CopyLine } from './CopyLine.js';
import { useDirectionWrites, type Direction } from './data.js';

export interface Asked {
  direction: Direction;
  head: string;
  /** Where focus goes back to. */
  from: Element | null;
}

interface Props {
  project: string;
  asked: Asked;
  /** The other open directions, which using this one closes. */
  others: Direction[];
  /** The name the design's next version will have. */
  next: string;
  onUsed: () => void;
  onClose: () => void;
}

const heading = (name: string, error: ApiError | null) => {
  if (!error) return `Make “${name}” the next version?`;
  return `“${name}” cannot be the next version yet`;
};

function redo(name: string, files: string[]) {
  const what = files.length > 3 ? `${files.length} files` : files.join(' and ');
  return `Redo “${name}” on the latest design: ${what} changed on both sides.`;
}

/** What to do about a refusal that is not a clash of files. */
function said(error: ApiError, name: string): string {
  if (error.code === 'head_moved')
    return `${error.message.includes('design') && !error.message.includes('direction') ? 'The design' : `“${name}” or the design`} changed while you were looking. Nothing was changed. Close this, look again, then try again.`;
  if (error.code === 'design_invalid')
    return `The design with “${name}” in it would not be valid, so nothing was changed. Ask your agent to start a new direction from the design and fix this:`;
  if (error.code === 'direction_closed') return `“${name}” is closed already. Nothing was changed.`;
  return error.message;
}

function Refused({ error, name }: { error: ApiError; name: string }) {
  const files = (error.problems ?? []).map((p) => p.path ?? p.message);
  if (error.code !== 'merge_conflict')
    return (
      <>
        <p role="alert">{said(error, name)}</p>
        {error.code === 'design_invalid' && (
          <DialogList className="dr-files" label="Problems">
            {error.problems?.map((p) => (
              <li key={`${p.path}:${p.message}`}>
                <code>{p.path}</code> {p.message}
              </li>
            ))}
          </DialogList>
        )}
      </>
    );
  return (
    <>
      <p role="alert">
        These files changed both here and in the design since it started. Beetle Design never merges inside a file.
      </p>
      <DialogList className="dr-files" label="Files changed on both sides">
        {files.map((file) => (
          <li key={file}>
            <code>{file}</code>
          </li>
        ))}
      </DialogList>
      <p className="quiet">Nothing has changed. Ask your agent to redo them:</p>
      <CopyLine words={redo(name, files)} />
    </>
  );
}

export function UseDialog({ project, asked, others, next, onUsed, onClose }: Props) {
  const title = useId();
  const cancel = useRef<HTMLButtonElement>(null);
  const { use } = useDirectionWrites(project);
  const { direction, head, from } = asked;
  const error = use.error instanceof ApiError ? use.error : null;
  const busy = use.isPending;
  // A refusal takes the confirm button away: focus moves to Close, so Escape and Enter still work.
  useEffect(() => {
    if (error) cancel.current?.focus();
  }, [error]);
  const confirm = () => !busy && use.mutate({ id: direction.id, head }, { onSuccess: onUsed });
  return (
    <Dialog
      labelledBy={title}
      className="dr-dialog"
      canClose={!busy}
      onClose={onClose}
      initialFocus={cancel}
      returnFocus={() => (from instanceof HTMLElement && from.isConnected ? from : null)}
    >
      <h2 id={title}>{heading(direction.name, error)}</h2>
      <div className="dialog-body">
        {error ? (
          <Refused error={error} name={direction.name} />
        ) : (
          <>
            <p>It becomes {next}, the design’s next version. Changes made to the design since it started are kept.</p>
            {others.length > 0 && (
              <>
                <p>These are closed, and kept until someone removes them:</p>
                <DialogList className="dr-others" label="Directions that are closed">
                  {others.map((other) => (
                    <li key={other.id}>{other.name}</li>
                  ))}
                </DialogList>
              </>
            )}
          </>
        )}
      </div>
      <div className="dialog-foot">
        <button
          ref={cancel}
          type="button"
          className={error ? 'btn' : 'btn ghost'}
          aria-disabled={busy}
          onClick={() => !busy && onClose()}
        >
          {error ? 'Close' : 'Cancel'}
        </button>
        {!error && (
          <button type="button" className="btn" aria-disabled={busy} onClick={confirm}>
            {busy ? 'Making…' : 'Make next version'}
          </button>
        )}
      </div>
    </Dialog>
  );
}
