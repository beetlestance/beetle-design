/* What asks before a design's next version is made from variants, and says why it was not: shared
   by the picks (PicksDialog.tsx) and by using one variant whole (UseDialog.tsx). */
import { useEffect, useId, useRef, type ReactNode, type Ref } from 'react';
import type { ApiError } from '../../app/api.js';
import { Dialog } from '../../components/Dialog.js';
import { DialogList } from '../../components/DialogList.js';
import { CopyLine } from './CopyLine.js';

export const listed = new Intl.ListFormat('en', { style: 'long', type: 'conjunction' });

const filesOf = (error: ApiError) => (error.problems ?? []).map((p) => ({ path: p.path ?? '', why: p.message }));

/** The variants a refusal's files name. */
export const namedIn = (error: ApiError) => [
  ...new Set(filesOf(error).flatMap(({ why }) => [...why.matchAll(/“([^”]+)”/g)].map((m) => m[1] as string))),
];

function Files({ error, why }: { error: ApiError; why?: boolean }) {
  return (
    <DialogList className="dr-files" label="Files">
      {filesOf(error).map((file) => (
        <li key={`${file.path}:${file.why}`}>
          <code>{file.path}</code>
          {why && ` ${file.why}`}
        </li>
      ))}
    </DialogList>
  );
}

function Clash({ error }: { error: ApiError }) {
  const names = namedIn(error);
  const what = filesOf(error).length > 1 ? 'these files' : 'this file';
  return (
    <>
      <p role="alert">
        {listed.format(names)} {names.length > 2 ? 'all' : 'both'} change {what}. Beetle Design never merges inside a
        file.
      </p>
      <Files error={error} why={names.length > 2 || filesOf(error).length > 1} />
      <p className="quiet">Nothing has changed. Unpick one.</p>
    </>
  );
}

function Since({ error, names }: { error: ApiError; names: string[] }) {
  const paths = filesOf(error).map((f) => f.path);
  const what = paths.length > 3 ? `${paths.length} files` : paths.join(' and ');
  return (
    <>
      <p role="alert">
        These files changed both here and in the design since it started. Beetle Design never merges inside a file.
      </p>
      <Files error={error} />
      {names.length === 1 ? (
        <>
          <p className="quiet">Nothing has changed. Ask your agent to redo them:</p>
          <CopyLine words={`Redo “${names[0]}” on the latest design: ${what} changed on both sides.`} />
        </>
      ) : (
        <p className="quiet">Nothing has changed.</p>
      )}
    </>
  );
}

const SAID: Record<string, string> = {
  head_moved: 'The design or a variant changed while you were looking. Look again, then try again.',
  design_invalid: 'The design with these picks in it would not be valid, so nothing was changed. Fix this:',
};

/** The installation names the variant that moved; a moved design it names by an id, which is not
    said. */
function movedSaid({ message }: ApiError) {
  const name = /^“[^”]+”/.exec(message)?.[0];
  if (!name) return SAID.head_moved;
  return `${name} changed while you were looking. Look again, then try again.`;
}

/** `names`: the variants a merge was refused for, where the files do not say. */
function Refused({ error, names }: { error: ApiError; names: string[] }) {
  if (error.code === 'picks_conflict') return <Clash error={error} />;
  if (error.code === 'merge_conflict') return <Since error={error} names={names} />;
  return (
    <>
      <p role="alert">{error.code === 'head_moved' ? movedSaid(error) : (SAID[error.code] ?? error.message)}</p>
      {error.code === 'design_invalid' && <Files error={error} why />}
    </>
  );
}

interface FootProps {
  refused: boolean;
  busy: boolean;
  /** There is something to confirm. */
  ready: boolean;
  cancel: Ref<HTMLButtonElement>;
  onConfirm: () => void;
  onClose: () => void;
}

function Foot({ refused, busy, ready, cancel, onConfirm, onClose }: FootProps) {
  return (
    <div className="dialog-foot">
      <button
        ref={cancel}
        type="button"
        className={refused ? 'btn' : 'btn ghost'}
        aria-disabled={busy}
        onClick={() => !busy && onClose()}
      >
        {refused ? 'Close' : 'Cancel'}
      </button>
      {!refused && (
        <button type="button" className="btn" aria-disabled={busy || !ready} onClick={onConfirm}>
          {busy ? 'Making…' : 'Make next version'}
        </button>
      )}
    </div>
  );
}

export function MakeDialog(
  props: Omit<FootProps, 'refused' | 'cancel'> & {
    heading: string;
    error: ApiError | null;
    /** As `Refused` takes them; else read from the files refused. */
    names?: string[] | undefined;
    /** Where focus goes back to. */
    from: Element | null;
    /** What making it will do. */
    children: ReactNode;
  },
) {
  const { heading, error, from, children, onClose, busy } = props;
  const title = useId();
  const cancel = useRef<HTMLButtonElement>(null);
  // A refusal takes the confirm button away: focus moves to Close, so Escape and Enter still work.
  useEffect(() => {
    if (error) cancel.current?.focus();
  }, [error]);
  return (
    <Dialog
      labelledBy={title}
      className="dr-dialog"
      canClose={!busy}
      onClose={onClose}
      initialFocus={cancel}
      returnFocus={() => (from instanceof HTMLElement && from.isConnected ? from : null)}
    >
      <h2 id={title}>{heading}</h2>
      <div className="dialog-body">
        {error && <Refused error={error} names={props.names ?? namedIn(error)} />}
        {children}
      </div>
      <Foot {...props} refused={error !== null} cancel={cancel} />
    </Dialog>
  );
}
