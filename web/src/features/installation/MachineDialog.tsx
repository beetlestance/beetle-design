/* Registering a machine, by hand or from one seen, and editing a service account
   (docs/design/reference/access-services-register-*). Permissions apply on every project of the
   organisations an account covers. */
import { useRef, useState } from 'react';
import { useAccount } from '../../app/account.js';
import { AccessSheet } from '../../components/AccessSheet.js';
import { problemOf } from './member-data.js';
import {
  machinePermissions,
  register,
  save,
  useMachinesChanged,
  type Account,
  type MachinePermission,
  type Seen,
} from './machine-data.js';

/** What the dialog is about: an account to edit, a seen machine to register, or neither. */
export interface Target {
  account?: Account;
  seen?: Seen;
}

interface FieldProps {
  label: string;
  value: string;
  onChange: (value: string) => void;
  max: number;
  hint?: string;
  readOnly?: boolean;
  field?: React.RefObject<HTMLInputElement | null>;
}

function Field({ label, value, onChange, max, hint, readOnly, field }: FieldProps) {
  return (
    <label className="ac-field">
      <span className="ac-label">{label}</span>
      <input
        ref={field}
        className="vw-input"
        type="text"
        value={value}
        maxLength={max}
        readOnly={readOnly}
        autoComplete="off"
        spellCheck={false}
        onChange={(event) => onChange(event.target.value)}
      />
      {hint && <span className="dim">{hint}</span>}
    </label>
  );
}

interface PermissionsProps {
  chosen: ReadonlySet<MachinePermission>;
  onChosen: (chosen: ReadonlySet<MachinePermission>) => void;
}

function Permissions({ chosen, onChosen }: PermissionsProps) {
  const toggle = (value: MachinePermission) => {
    const next = new Set(chosen);
    if (!next.delete(value)) next.add(value);
    onChosen(next);
  };
  return (
    <fieldset className="ac-field">
      <legend>Permissions</legend>
      <div className="ac-grid">
        {machinePermissions.map(({ value, name, help }) => (
          <label key={value} className={`ac-check${value === 'read' ? ' is-off' : ''}`}>
            <input
              type="checkbox"
              checked={value === 'read' || chosen.has(value)}
              disabled={value === 'read'}
              onChange={() => toggle(value)}
            />
            <span>
              {name}
              <span className="dim">{help}</span>
            </span>
          </label>
        ))}
      </div>
      <span className="dim">They apply on every project it covers. A machine never comments or decides.</span>
    </fieldset>
  );
}

interface CoverProps {
  /** Null: every organisation. */
  chosen: ReadonlySet<string> | null;
  onChosen: (chosen: ReadonlySet<string> | null) => void;
}

function Organisations({ chosen, onChosen }: CoverProps) {
  const organisations = useAccount().data?.organisations ?? [];
  const toggle = (id: string) => {
    const next = new Set(chosen);
    if (!next.delete(id)) next.add(id);
    onChosen(next);
  };
  return (
    <fieldset className="ac-field">
      <legend>Organisations</legend>
      <div className="seg tray" role="group" aria-label="Organisations">
        <button type="button" aria-pressed={!chosen} onClick={() => onChosen(null)}>
          Every organisation
        </button>
        <button type="button" aria-pressed={!!chosen} onClick={() => onChosen(chosen ?? new Set())}>
          Chosen organisations
        </button>
      </div>
      {chosen && (
        <div className="ac-grid dialog-list">
          {organisations.map((organisation) => (
            <label key={organisation.id} className="ac-check">
              <input type="checkbox" checked={chosen.has(organisation.id)} onChange={() => toggle(organisation.id)} />
              <span>{organisation.name}</span>
            </label>
          ))}
        </div>
      )}
    </fieldset>
  );
}

/** What the dialog covers, asked only where there is something to choose. */
function useCover(account: Account | undefined) {
  const several = (useAccount().data?.organisations.length ?? 0) > 1;
  const [chosen, setChosen] = useState<ReadonlySet<string> | null>(() =>
    account?.organisations ? new Set(account.organisations) : null,
  );
  const asked = several || !!account?.organisations;
  return {
    field: asked ? <Organisations chosen={chosen} onChosen={setChosen} /> : null,
    sent: asked ? { organisations: chosen && [...chosen] } : {},
    empty: chosen?.size === 0,
  };
}

/** The permissions as sent: read always, then those ticked. */
const chosenOf = (chosen: ReadonlySet<MachinePermission>) =>
  machinePermissions.map((p) => p.value).filter((p) => p === 'read' || chosen.has(p));

/** What the subject field says for where the dialog came from. */
function subjectHint({ account, seen }: Target): string {
  if (seen) return 'Filled from the refused request. A token must match this subject and the client ID.';
  if (account) return 'A subject cannot change; delete the account and register the other one.';
  return 'The sub claim of the machine’s access token.';
}

export const ONLY_YOURS =
  'Register only a client you know to be one of your machines: a person’s token can appear here too.';

const wordsOf = ({ account }: Target) =>
  account ? { title: `Edit ${account.name}`, confirm: 'Save' } : { title: 'Register a machine', confirm: 'Register' };

/** The fields as the dialog opens: the account's, else the seen machine's, else empty. */
function startOf({ account, seen }: Target) {
  const from = account ?? seen ?? { clientId: null, subject: '' };
  // A seen machine is offered its client ID as a name.
  const name = account?.name ?? seen?.clientId?.slice(0, 60) ?? '';
  return { name, clientId: from.clientId ?? '', subject: from.subject };
}

interface Props {
  target: Target;
  returnFocus: () => HTMLElement | null;
  onClose: () => void;
}

/** Sends the form once; the lists are read again before the dialog closes. */
function useSubmit(send: () => Promise<unknown>, onClose: () => void) {
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState('');
  const changed = useMachinesChanged();
  const submit = async () => {
    setBusy(true);
    setProblem('');
    try {
      await send();
      await changed();
      onClose();
    } catch (error) {
      setProblem(problemOf(error));
      setBusy(false);
    }
  };
  return { busy, problem, submit };
}

export function MachineDialog({ target, returnFocus, onClose }: Props) {
  const { account } = target;
  const first = useRef<HTMLInputElement>(null);
  const [fields, setFields] = useState(() => startOf(target));
  const [chosen, setChosen] = useState<ReadonlySet<MachinePermission>>(new Set(account?.permissions));
  const set = (key: keyof typeof fields) => (value: string) => setFields({ ...fields, [key]: value });
  const cover = useCover(account);
  const { busy, problem, submit } = useSubmit(() => {
    const sent = { ...fields, ...cover.sent, name: fields.name.trim(), permissions: chosenOf(chosen) };
    return account ? save(account, sent) : register(sent);
  }, onClose);
  return (
    <AccessSheet
      {...wordsOf(target)}
      busy={busy}
      incomplete={!fields.name.trim() || !fields.subject || cover.empty}
      problem={problem}
      initialFocus={first}
      returnFocus={returnFocus}
      onSubmit={() => void submit()}
      onClose={onClose}
    >
      {!account && <p className="ac-help">{ONLY_YOURS} No secret is stored here.</p>}
      <Field label="Name" value={fields.name} onChange={set('name')} max={60} field={first} />
      <Field
        label="Client ID"
        value={fields.clientId}
        onChange={set('clientId')}
        max={200}
        hint="Optional. When set, a token’s azp or client_id must be this."
      />
      <Field
        label="Subject (sub)"
        value={fields.subject}
        onChange={set('subject')}
        max={255}
        readOnly={account !== undefined}
        hint={subjectHint(target)}
      />
      {cover.field}
      <Permissions chosen={chosen} onChosen={setChosen} />
    </AccessSheet>
  );
}
