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

export interface PushTokenControlProps {
  /** Read the status at once (in a dialog that opened for it) instead of showing **Manage push token**. */
  start?: boolean;
  /** Called when the flow ends: cancelled, or the new token was copied and Done pressed. */
  onDone?: () => void;
  /** Called when a token was created or replaced. */
  onChanged?: () => void;
}

/** The push token's state: its status once read, the new token once made, and why a step failed. */
function usePushToken(start: boolean, onChanged: (() => void) | undefined) {
  const [status, setStatus] = useState<Tagged<PushTokenStatus>>();
  const [token, setToken] = useState<string>();
  const [problem, setProblem] = useState('');
  const [busy, setBusy] = useState(false);
  const started = useRef(start);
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
      onChanged?.();
    } catch (error) {
      setProblem(error instanceof ApiError ? error.message : 'Could not save the push token.');
    } finally {
      setStatus(undefined);
      setBusy(false);
    }
  };
  const reset = () => {
    setToken(undefined);
    setStatus(undefined);
  };
  return { status, token, problem, busy, started, manage, issue, reset };
}

/** **Manage push token**: read its status, confirm creating or replacing it, then show it once. */
export function PushTokenControl({ start = false, onDone, onChanged }: PushTokenControlProps) {
  const flow = usePushToken(start, onChanged);
  const { status, token, problem, busy } = flow;
  const control = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (flow.started.current) control.current?.focus();
  }, [flow.started, status, token]);
  const opened = useRef(false);
  useEffect(() => {
    if (!start || opened.current) return;
    opened.current = true;
    void flow.manage();
  });
  const finish = () => {
    flow.reset();
    onDone?.();
  };
  return (
    <>
      {token ? (
        <RevealedToken token={token} control={control} onDone={finish} />
      ) : status ? (
        <ConfirmTokenChange
          configured={status.value.configured}
          busy={busy}
          control={control}
          onConfirm={() => void flow.issue(status.etag)}
          onCancel={finish}
        />
      ) : start && !problem ? null : (
        <button
          type="button"
          className="btn ghost"
          ref={control}
          aria-disabled={busy}
          onClick={() => void flow.manage()}
        >
          Manage push token
        </button>
      )}
      {problem && (
        <p className="up-problem" role="alert">
          {problem}
        </p>
      )}
    </>
  );
}

export function PushWays({ heading: H = 'h2' }: { heading?: 'h2' | 'h3' }) {
  return (
    <div className="way">
      <H>Push from a project</H>
      <p>Send a bundle from a project, CI or another integration with a push token.</p>
      <p>
        <a href="/docs/start/first-import/">Import a .zip with one request</a> or use the{' '}
        <a href="/docs/reference/api/#upload-protocol">Upload API</a>.
      </p>
      <PushTokenControl />
    </div>
  );
}
