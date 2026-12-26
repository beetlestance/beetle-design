/* Create token, then the secret, shown this once (decision 022, stage 3). */
import { useId, useRef, useState, type ReactNode } from 'react';
import type { TokenCreatedResponse } from '@beetle-design/contracts';
import { useAccount, useProgramOrigin } from '../../app/account.js';
import { AccessSheet } from '../../components/AccessSheet.js';
import { Dialog } from '../../components/Dialog.js';
import { tip } from '../../components/HoverLabel.js';
import { problemOf } from '../installation/member-data.js';
import { allowed, createToken, permissionName, permissions, useTokensChanged, type Permission } from './data.js';

const lifetimes = [
  [30, '30 days'],
  [90, '90 days'],
  [365, '1 year'],
] as const;

const longDay = new Intl.DateTimeFormat(undefined, { day: 'numeric', month: 'long', year: 'numeric' });
const inDays = (days: number) => longDay.format(new Date(Date.now() + days * 24 * 3_600_000));

function Lifetime({ days, onDays }: { days: number; onDays: (days: number) => void }) {
  return (
    <fieldset className="ac-field">
      <legend>Expires</legend>
      <div className="seg tray">
        {lifetimes.map(([value, label]) => (
          <button key={value} type="button" aria-pressed={days === value} onClick={() => onDays(value)}>
            {label}
          </button>
        ))}
      </div>
      <span className="dim">{inDays(days)}. Every token expires; 1 year at most.</span>
    </fieldset>
  );
}

interface PermissionsProps {
  may: ReadonlySet<Permission>;
  chosen: ReadonlySet<Permission>;
  onChosen: (chosen: ReadonlySet<Permission>) => void;
}

function Permissions({ may, chosen, onChosen }: PermissionsProps) {
  const toggle = (value: Permission) => {
    const next = new Set(chosen);
    if (!next.delete(value)) next.add(value);
    onChosen(next);
  };
  return (
    <fieldset className="ac-field">
      <legend>Permissions</legend>
      {permissions.map(({ value, name, help }) => {
        const fixed = value === 'read';
        const off = fixed || !may.has(value);
        return (
          <label key={value} className={`ac-check${off ? ' is-off' : ''}`}>
            <input
              type="checkbox"
              checked={fixed || (chosen.has(value) && may.has(value))}
              disabled={off}
              onChange={() => toggle(value)}
            />
            <span>
              {name}
              <span className="dim">{may.has(value) ? help : 'Your role cannot do this'}</span>
            </span>
          </label>
        );
      })}
      <span className="dim">
        The token acts as you on the projects you can reach, within your role there. A Reviewer’s token cannot upload or
        edit designs, whatever is ticked.
      </span>
    </fieldset>
  );
}

interface FormProps {
  returnFocus: () => HTMLElement | null;
  onClose: () => void;
  onCreated: (created: TokenCreatedResponse) => void;
}

function TokenForm({ returnFocus, onClose, onCreated }: FormProps) {
  const session = useAccount().data;
  const field = useRef<HTMLInputElement>(null);
  const [name, setName] = useState('');
  const [days, setDays] = useState(90);
  const [chosen, setChosen] = useState<ReadonlySet<Permission>>(new Set());
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState('');
  const changed = useTokensChanged();
  const may = allowed(session);
  const submit = async () => {
    setBusy(true);
    setProblem('');
    try {
      const wanted = permissions.map((p) => p.value).filter((p) => may.has(p) && (p === 'read' || chosen.has(p)));
      const created = await createToken({ name: name.trim(), permissions: wanted, days });
      void changed();
      onCreated(created);
    } catch (error) {
      setProblem(problemOf(error));
      setBusy(false);
    }
  };
  return (
    <AccessSheet
      title="Create token"
      confirm="Create token"
      busy={busy}
      incomplete={!name.trim()}
      problem={problem}
      initialFocus={field}
      returnFocus={returnFocus}
      onSubmit={() => void submit()}
      onClose={onClose}
    >
      <label className="ac-field">
        <span className="ac-label">Name</span>
        <input
          ref={field}
          className="vw-input"
          type="text"
          value={name}
          maxLength={60}
          placeholder="CI upload"
          autoComplete="off"
          spellCheck={false}
          onChange={(event) => setName(event.target.value)}
        />
        <span className="dim">
          Shown beside what it does: “{name.trim() || 'CI upload'} · {session?.account.name}”
        </span>
      </label>
      <Lifetime days={days} onDays={setDays} />
      <Permissions may={may} chosen={chosen} onChosen={setChosen} />
    </AccessSheet>
  );
}

function Copy({ text, label }: { text: string; label: string }) {
  const [said, setSaid] = useState('');
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(text);
      setSaid('Copied');
    } catch {
      setSaid('Select it and copy');
    }
  };
  return (
    <div className="cmd">
      <code>{text}</code>
      <button type="button" className="btn ghost" aria-label={`Copy ${label}`} onClick={() => void copy()}>
        {said === 'Copied' ? 'Copied' : 'Copy'}
      </button>
      <span className="sr-only" role="status">
        {said}
      </span>
    </div>
  );
}

interface CreatedProps {
  created: TokenCreatedResponse;
  returnFocus: () => HTMLElement | null;
  onClose: () => void;
}

/** The only place the secret shows: Escape does not close it, so it is not lost by accident. */
function TokenSecret({ created, returnFocus, onClose }: CreatedProps) {
  const titleId = useId();
  const done = useRef<HTMLButtonElement>(null);
  const { secret, token } = created;
  const programs = useProgramOrigin(window.location.origin);
  const curl = `curl -H "Authorization: Bearer $BEETLE_DESIGN_TOKEN" ${programs}/api/v1/projects`;
  return (
    <Dialog
      labelledBy={titleId}
      className="ac-sheet"
      canClose={false}
      onClose={onClose}
      initialFocus={done}
      returnFocus={returnFocus}
    >
      <div className="sheet-head">
        <h2 id={titleId}>Copy your token now</h2>
        <button type="button" className="icon-btn sheet-close" aria-label="Close" {...tip('Close')} onClick={onClose}>
          <span aria-hidden="true">×</span>
        </button>
      </div>
      <div className="ac-form">
        <p>It is shown once. Beetle Design keeps only its hash, so a lost token is revoked and made again.</p>
        <Copy text={secret} label="token" />
        <Copy text={curl} label="curl example" />
        <p className="dim">
          {token.name} · {token.permissions.map(permissionName).join(', ')} · expires{' '}
          {longDay.format(new Date(token.expiresAt))}
        </p>
        <div className="dialog-foot">
          <button ref={done} type="button" className="btn primary" onClick={onClose}>
            Done
          </button>
        </div>
      </div>
    </Dialog>
  );
}

/** The **Create token** button and its two dialogs, apart: the button stands where the page has
    room for it, while the dialogs stay mounted as the list behind them changes. */
export function useCreateToken(): { button: ReactNode; dialogs: ReactNode } {
  const button = useRef<HTMLButtonElement>(null);
  const [step, setStep] = useState<'closed' | 'form' | TokenCreatedResponse>('closed');
  const returnFocus = () => button.current;
  const close = () => setStep('closed');
  return {
    button: (
      <button ref={button} type="button" className="btn primary" aria-haspopup="dialog" onClick={() => setStep('form')}>
        Create token
      </button>
    ),
    dialogs: (
      <>
        {step === 'form' && <TokenForm returnFocus={returnFocus} onClose={close} onCreated={setStep} />}
        {typeof step === 'object' && <TokenSecret created={step} returnFocus={returnFocus} onClose={close} />}
      </>
    ),
  };
}
