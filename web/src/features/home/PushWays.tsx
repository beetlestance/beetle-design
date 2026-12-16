import { useEffect, useRef, useState, type Ref } from 'react';
import { checkPushTokenResponse, checkPushTokenStatus, type PushTokenStatus } from '@beetle-design/contracts';
import { ApiError, csrfToken, getTagged, write, type Tagged } from '../../app/api.js';

const path = '/push-token';

function RevealedToken({
  token,
  onDone,
  control,
}: {
  token: string;
  onDone: () => void;
  control: Ref<HTMLButtonElement>;
}) {
  const [copied, setCopied] = useState('');
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(token);
      setCopied('Copied.');
    } catch {
      setCopied('Select the token to copy it manually.');
    }
  };
  return (
    <>
      <p>Copy and save this token now. It is shown once.</p>
      <div className="cmd">
        <code>{token}</code>
        <button type="button" className="btn ghost" ref={control} onClick={() => void copy()}>
          Copy token
        </button>
      </div>
      <span role="status">{copied}</span>
      <button type="button" className="btn ghost" onClick={onDone}>
        Done
      </button>
    </>
  );
}

function ConfirmTokenChange(props: {
  configured: boolean;
  busy: boolean;
  control: Ref<HTMLButtonElement>;
  onConfirm: () => void;
  onCancel: () => void;
}) {
  return (
    <>
      {props.configured && <p>Replacing the token stops every integration using it until you update it.</p>}
      <div>
        <button type="button" className="btn" ref={props.control} aria-disabled={props.busy} onClick={props.onConfirm}>
          {props.configured ? 'Replace push token' : 'Create push token'}
        </button>{' '}
        <button type="button" className="btn ghost" disabled={props.busy} onClick={props.onCancel}>
          Cancel
        </button>
      </div>
    </>
  );
}

export function PushWays({ heading: H = 'h2' }: { heading?: 'h2' | 'h3' }) {
  const [status, setStatus] = useState<Tagged<PushTokenStatus>>();
  const [token, setToken] = useState<string>();
  const [problem, setProblem] = useState('');
  const [busy, setBusy] = useState(false);
  const control = useRef<HTMLButtonElement>(null);
  const started = useRef(false);
  useEffect(() => {
    if (started.current) control.current?.focus();
  }, [status, token]);

  const manage = async () => {
    if (busy) return;
    started.current = true;
    setBusy(true);
    setProblem('');
    try {
      setStatus(await getTagged(path, checkPushTokenStatus));
    } catch (error) {
      setProblem(error instanceof ApiError ? error.message : 'Could not read push token status.');
    } finally {
      setBusy(false);
    }
  };

  const issue = async (expected: string) => {
    if (busy) return;
    setBusy(true);
    setProblem('');
    try {
      const csrf = await csrfToken();
      const result = await write(
        path,
        { csrf, method: 'PUT', headers: { 'if-match': expected } },
        checkPushTokenResponse,
      );
      setToken(result.token);
    } catch (error) {
      setProblem(error instanceof ApiError ? error.message : 'Could not save the push token.');
    } finally {
      setStatus(undefined);
      setBusy(false);
    }
  };

  return (
    <div className="way">
      <H>Push from a project</H>
      <p>Send a bundle from a project, CI or another integration with a push token.</p>
      <p>
        <a href="/docs/start/first-import/">Import a .zip with one request</a> or use the{' '}
        <a href="/docs/reference/api/#upload-protocol">Upload API</a>.
      </p>
      {token ? (
        <RevealedToken token={token} control={control} onDone={() => setToken(undefined)} />
      ) : status ? (
        <ConfirmTokenChange
          configured={status.value.configured}
          busy={busy}
          control={control}
          onConfirm={() => void issue(status.etag)}
          onCancel={() => setStatus(undefined)}
        />
      ) : (
        <button type="button" className="btn ghost" ref={control} aria-disabled={busy} onClick={() => void manage()}>
          Manage push token
        </button>
      )}
      {problem && (
        <p className="up-problem" role="alert">
          {problem}
        </p>
      )}
    </div>
  );
}
