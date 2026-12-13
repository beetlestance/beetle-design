import { useState, type FormEvent } from 'react';
import { PanesMark } from '../../components/PanesMark.js';
import { Command } from '../../components/Command.js';
import { ApiError, startSession } from '../../app/api.js';

/** Network access: a new browser proves it was let in with a one-time code (decision 015). */
export function Pair({ onPaired }: { onPaired: () => void }) {
  const [code, setCode] = useState('');
  const [problem, setProblem] = useState<string | undefined>();
  const [busy, setBusy] = useState(false);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setBusy(true);
    setProblem(undefined);
    try {
      await startSession(code);
      onPaired();
    } catch (error) {
      setProblem(error instanceof ApiError ? error.message : 'Pairing failed.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="first-run" aria-labelledby="pair-title">
      <PanesMark size={44} />
      <h1 id="pair-title">Pair this browser</h1>
      <p className="lead">This installation is reached over a network, so each browser needs a one-time code.</p>
      <p>On the machine that runs it:</p>
      <Command text="docker compose run --rm setup pair" />
      <form className="pair" onSubmit={(event) => void submit(event)}>
        <label htmlFor="pairing-code">Pairing code</label>
        <input
          id="pairing-code"
          name="pairing-code"
          autoComplete="one-time-code"
          spellCheck={false}
          placeholder="ABCDE-FGHJK-MNPQR"
          value={code}
          onChange={(event) => setCode(event.target.value)}
          aria-describedby={problem ? 'pairing-problem' : undefined}
          required
        />
        <button type="submit" className="btn" disabled={busy}>
          {busy ? 'Pairing' : 'Pair'}
        </button>
        {problem && (
          <p id="pairing-problem" className="pair-problem" role="alert">
            {problem}
          </p>
        )}
      </form>
    </section>
  );
}
