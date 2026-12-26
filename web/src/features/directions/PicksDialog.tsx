/* "Make the next version" from picks: what it will do, or why the picks cannot be put together. The
   installation is asked first, without changing anything. */
import { useEffect, useId, useRef } from 'react';
import { ApiError } from '../../app/api.js';
import { Dialog } from '../../components/Dialog.js';
import { DialogList } from '../../components/DialogList.js';
import { CopyLine } from './CopyLine.js';
import { usePicksPreview, useDirectionWrites, type PicksRequest } from './data.js';

/** What was on view when the person asked. */
export interface Asked {
  request: PicksRequest;
  /** Where focus goes back to. */
  from: Element | null;
}

interface Props {
  project: string;
  asked: Asked;
  /** The open variants' names by id: all of them are closed. */
  variants: ReadonlyMap<string, string>;
  titleOf: (screen: string) => string;
  /** The screens variants change that nobody picked. */
  unpicked: string[];
  /** The name the design's next version will have. */
  next: string;
  onMade: () => void;
  onClose: () => void;
}

const listed = new Intl.ListFormat('en', { style: 'long', type: 'conjunction' });

const filesOf = (error: ApiError) => (error.problems ?? []).map((p) => ({ path: p.path ?? '', why: p.message }));

/** The variants a refusal's files name. */
const namedIn = (error: ApiError) => [
  ...new Set(filesOf(error).flatMap(({ why }) => [...why.matchAll(/“([^”]+)”/g)].map((m) => m[1] as string))),
];

function headingOf(error: ApiError | null, count: number) {
  if (!error) return `Make the next version from ${count === 1 ? '1 pick' : `${count} picks`}?`;
  if (error.code === 'picks_conflict') return 'These picks cannot be put together';
  if (error.code === 'head_moved') return 'Make the next version';
  const names = namedIn(error);
  const what = names.length === 1 ? `“${names[0]}”` : 'These picks';
  return `${what} cannot be the next version yet`;
}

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

function Since({ error }: { error: ApiError }) {
  const names = namedIn(error);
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
  head_moved: 'The design or a variant changed while you were looking. Nothing was changed. Close this and try again.',
  design_invalid: 'The design with these picks in it would not be valid, so nothing was changed. Fix this:',
};

/** The installation names the variant that moved; a moved design it names by an id, which is not
    said. */
function movedSaid({ message }: ApiError) {
  const name = /^“[^”]+”/.exec(message)?.[0];
  if (!name) return SAID.head_moved;
  return `${name} changed while you were looking. Nothing was changed. Close this, look again, then try again.`;
}

function Refused({ error }: { error: ApiError }) {
  if (error.code === 'picks_conflict') return <Clash error={error} />;
  if (error.code === 'merge_conflict') return <Since error={error} />;
  return (
    <>
      <p role="alert">{error.code === 'head_moved' ? movedSaid(error) : (SAID[error.code] ?? error.message)}</p>
      {error.code === 'design_invalid' && <Files error={error} why />}
    </>
  );
}

type Also = NonNullable<ReturnType<typeof usePicksPreview>['data']>['also'];

function Plan(props: Props & { also: Also }) {
  const { asked, variants, titleOf, unpicked, next, also } = props;
  return (
    <>
      <p>It becomes {next}, the design’s next version. Changes made to the design since they started are kept.</p>
      <DialogList className="dr-others" label="Picks">
        {Object.entries(asked.request.picks).map(([screen, id]) => (
          <li key={screen}>
            {titleOf(screen)} from {variants.get(id as string)}
          </li>
        ))}
      </DialogList>
      {unpicked.length > 0 && (
        <p>
          {listed.format(unpicked.map(titleOf))} {unpicked.length === 1 ? 'keeps' : 'keep'} today’s layout.
        </p>
      )}
      {also.map(({ direction, files, screens }) => (
        <p key={direction}>
          {variants.get(direction)} also changes {listed.format(files)}, which changes{' '}
          {listed.format(screens.map(titleOf))} too.
        </p>
      ))}
      <p className="quiet">
        {variants.size === 1
          ? 'The variant is closed, and kept until someone removes it.'
          : `The ${variants.size} variants are closed, and kept until someone removes them.`}
      </p>
    </>
  );
}

/** The dry run, then the making of it: what either refused, and whether it can be confirmed. */
function useMakingIt({ project, asked, onMade }: Props) {
  const preview = usePicksPreview(project, asked.request);
  const { make } = useDirectionWrites(project);
  const failed = make.error ?? preview.error;
  const error = failed instanceof ApiError ? failed : null;
  const busy = make.isPending;
  const plan = error ? undefined : preview.data;
  // Not the call's own onSuccess: with every variant closed, this view is gone before it would run.
  // A refusal is read from `make.error`.
  const confirm = () => !busy && plan && void make.mutateAsync(asked.request).then(onMade, () => undefined);
  return { error, busy, plan, confirm };
}

function Foot(props: ReturnType<typeof useMakingIt> & { cancel: React.Ref<HTMLButtonElement>; onClose: () => void }) {
  const { error, busy, plan, confirm, cancel, onClose } = props;
  return (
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
        <button type="button" className="btn" aria-disabled={busy || !plan} onClick={confirm}>
          {busy ? 'Making…' : 'Make next version'}
        </button>
      )}
    </div>
  );
}

export function PicksDialog(props: Props) {
  const { asked, onClose } = props;
  const title = useId();
  const cancel = useRef<HTMLButtonElement>(null);
  const making = useMakingIt(props);
  const { error, busy, plan } = making;
  // A refusal takes the confirm button away: focus moves to Close, so Escape and Enter still work.
  useEffect(() => {
    if (error) cancel.current?.focus();
  }, [error]);
  const { from } = asked;
  return (
    <Dialog
      labelledBy={title}
      className="dr-dialog"
      canClose={!busy}
      onClose={onClose}
      initialFocus={cancel}
      returnFocus={() => (from instanceof HTMLElement && from.isConnected ? from : null)}
    >
      <h2 id={title}>{headingOf(error, Object.keys(asked.request.picks).length)}</h2>
      <div className="dialog-body">
        {error && <Refused error={error} />}
        {plan && <Plan {...props} also={plan.also} />}
        {!error && !plan && <p role="status">Checking the picks…</p>}
      </div>
      <Foot {...making} cancel={cancel} onClose={onClose} />
    </Dialog>
  );
}
