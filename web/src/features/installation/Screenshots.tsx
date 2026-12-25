/* Which screenshots are kept: the choice, what the screenshots use, and before clearing is turned
   on, what it takes, to be confirmed. */
import { useRef, useState } from 'react';
import { ConfirmDialog } from '../../components/ConfirmDialog.js';
import { SetRow } from '../../components/SetRow.js';
import { fileSize } from '../home/ImportDialog.js';
import { previewScreenshots, useKeepScreenshots, type Installation as Facts, type Keeping } from './data.js';
import { plural, problemOf } from './member-data.js';

type Preview = Awaited<ReturnType<typeof previewScreenshots>>;

/** The choice, its confirmation and what saving said. */
function useChoice(saved: Keeping) {
  const keep = useKeepScreenshots();
  const [choice, setChoice] = useState<Keeping>(saved);
  const [preview, setPreview] = useState<Preview>();
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState('');
  const [done, setDone] = useState('');
  const run = async (work: () => Promise<void>) => {
    setBusy(true);
    setProblem('');
    setDone('');
    try {
      await work();
    } catch (error) {
      setProblem(problemOf(error));
    } finally {
      setBusy(false);
    }
  };
  const apply = async () => {
    await keep(choice);
    setPreview(undefined);
    setDone(
      choice === 'all' ? 'Saved. Every screenshot is kept from now.' : 'Saved. Older screenshots are being cleared.',
    );
  };
  // Turning clearing on deletes for good: what it takes is asked first.
  const save = () => run(async () => (choice === 'all' ? apply() : setPreview(await previewScreenshots())));
  const pick = (next: Keeping) => {
    setChoice(next);
    setDone('');
    setProblem('');
  };
  const cancel = () => {
    setPreview(undefined);
    setProblem('');
  };
  return { choice, pick, preview, busy, problem, done, save, confirm: () => run(apply), cancel };
}

function Choices(props: { choice: Keeping; kept: number; onPick: (keep: Keeping) => void }) {
  const { choice, kept, onPick } = props;
  return (
    <fieldset className="keep-choice">
      <legend className="sr-only">Which screenshots are kept</legend>
      <label className="ac-check">
        <input type="radio" name="keep" checked={choice === 'newest'} onChange={() => onPick('newest')} />
        <span>
          The newest {kept} versions of each project
          <span className="dim">And always any version that an unresolved comment or an approval refers to.</span>
        </span>
      </label>
      <label className="ac-check">
        <input type="radio" name="keep" checked={choice === 'all'} onChange={() => onPick('all')} />
        <span>Keep all</span>
      </label>
    </fieldset>
  );
}

function Takes({ preview, kept }: { preview: Preview; kept: number }) {
  const { versions, bytes } = preview;
  return (
    <>
      <p>
        {versions === 0
          ? 'No version loses its pictures now.'
          : `${plural(versions, 'version loses its', 'versions lose their')} pictures now, which frees ${fileSize(bytes)}.`}
      </p>
      <p>
        From then on, versions older than the newest {kept} of their project are cleared too. The versions, their
        comments and decisions stay. Cleared pictures cannot be brought back.
      </p>
    </>
  );
}

export function Screenshots({ facts }: { facts: Facts }) {
  const { keep, kept, bytes } = facts.screenshots;
  const state = useChoice(keep);
  const button = useRef<HTMLButtonElement>(null);
  const off = state.busy || state.choice === keep;
  const save = (
    <button ref={button} type="button" className="btn" aria-disabled={off} onClick={() => !off && void state.save()}>
      Save
    </button>
  );
  return (
    <SetRow label="Old screenshots" action={save}>
      <Choices choice={state.choice} kept={kept} onPick={state.pick} />
      <p className="dim">Older versions lose their screenshots. Their comments and approvals stay.</p>
      <p className="keep-used">Screenshots use {fileSize(bytes)}.</p>
      <p className={`set-note${state.problem && !state.preview ? ' is-fail' : ''}`} role="status">
        {state.preview ? '' : state.problem || state.done}
      </p>
      {state.preview && (
        <ConfirmDialog
          title="Clear old screenshots?"
          confirm="Clear old screenshots"
          busyLabel="Saving"
          busy={state.busy}
          problem={state.problem || undefined}
          onConfirm={() => void state.confirm()}
          onCancel={state.cancel}
          returnFocus={() => button.current}
        >
          <Takes preview={state.preview} kept={kept} />
        </ConfirmDialog>
      )}
    </SetRow>
  );
}
