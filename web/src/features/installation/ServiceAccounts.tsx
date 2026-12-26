/* The Service accounts tab (decision 022, stage 3; docs/design/reference/access-services-*): the
   registered machines, and those the provider vouched for that are not registered. */
import { useRef, useState, type ComponentProps } from 'react';
import { useAccount } from '../../app/account.js';
import { ConfirmDialog } from '../../components/ConfirmDialog.js';
import { Message } from '../../components/Message.js';
import { problemOf, when } from './member-data.js';
import { MachineDialog, type Target } from './MachineDialog.js';
import {
  permissionName,
  remove,
  setDisabled,
  useAccounts,
  useMachinesChanged,
  useSeen,
  type Account,
  type Accounts,
  type Seen,
} from './machine-data.js';

/** The organisations an account covers; null is every one, and later ones too. */
function Covers({ organisations }: { organisations: Account['organisations'] }) {
  const known = useAccount().data?.organisations ?? [];
  if (!organisations) return <>All projects</>;
  const names = organisations.map((id) => known.find((found) => found.id === id)?.name ?? id);
  return <>All projects in {names.join(', ')}</>;
}

/** Long subjects keep their ends: "6f1c…9a42". */
const short = (subject: string) => (subject.length > 16 ? `${subject.slice(0, 4)}…${subject.slice(-4)}` : subject);

interface RowProps {
  account: Account;
  onEdit: () => void;
  onToggle: () => void;
  onDelete: () => void;
}

function Row({ account, onEdit, onToggle, onDelete }: RowProps) {
  const toggle = account.disabled ? 'Enable' : 'Disable';
  return (
    <li className="ac-row ac-machines">
      <span>
        <b>{account.name}</b>
        {account.disabled && <span className="ac-chip ac-off">Disabled</span>}
        <span className="dim ac-sub-line">
          {account.clientId ? 'client ' : 'subject '}
          <code title={account.clientId ?? account.subject}>{account.clientId ?? short(account.subject)}</code>
        </span>
      </span>
      <span>
        <Covers organisations={account.organisations} />
      </span>
      <span className="ac-chips">
        {account.permissions.map((permission) => (
          <span key={permission} className="ac-chip">
            {permissionName(permission)}
          </span>
        ))}
      </span>
      <span className="dim">{when(account.lastUsedAt)}</span>
      <span className="ac-acts">
        <button type="button" className="btn plain" aria-label={`Edit ${account.name}`} onClick={onEdit}>
          Edit
        </button>
        <button type="button" className="btn plain" aria-label={`${toggle} ${account.name}`} onClick={onToggle}>
          {toggle}
        </button>
        <button type="button" className="btn plain" aria-label={`Delete ${account.name}`} onClick={onDelete}>
          Delete
        </button>
      </span>
    </li>
  );
}

function SeenList({ machines, onRegister }: { machines: Seen[]; onRegister: (machine: Seen) => void }) {
  if (machines.length === 0) return null;
  return (
    <>
      <h2 className="ac-h2">
        Seen, not registered <span className="dim">· a valid provider token, refused</span>
      </h2>
      <p className="ac-help">{ONLY_YOURS}</p>
      <ul className="hp-list" aria-label="Seen, not registered">
        {machines.map((machine) => (
          <li key={machine.subject} className="ac-row ac-seen">
            <span>
              <b>{machine.clientId ?? 'Unknown client'}</b>
              <span className="dim ac-sub-line" title={machine.subject}>
                subject {short(machine.subject)}
              </span>
            </span>
            <span className="dim">
              {machine.refused} refused {machine.refused === 1 ? 'request' : 'requests'}
            </span>
            <span className="dim">
              Last {when(machine.lastSeenAt).replace(/^(Today|Yesterday)/, (d) => d.toLowerCase())}
            </span>
            <button
              type="button"
              className="btn ghost"
              aria-label={`Register ${machine.clientId ?? short(machine.subject)}`}
              onClick={() => onRegister(machine)}
            >
              Register
            </button>
          </li>
        ))}
      </ul>
    </>
  );
}

interface DeleteProps {
  account: Account;
  returnFocus: () => HTMLElement | null;
  onClose: () => void;
}

function Delete({ account, returnFocus, onClose }: DeleteProps) {
  const changed = useMachinesChanged();
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState('');
  const confirm = async () => {
    setBusy(true);
    setProblem('');
    try {
      await remove(account);
      await changed();
      onClose();
    } catch (error) {
      setProblem(problemOf(error));
      setBusy(false);
    }
  };
  return (
    <ConfirmDialog
      title={`Delete ${account.name}?`}
      confirm="Delete"
      busyLabel="Deleting"
      busy={busy}
      problem={problem}
      onConfirm={() => void confirm()}
      onCancel={onClose}
      returnFocus={returnFocus}
    >
      <p>
        The machine is refused from its next request. What it did stays under its name. The client at the provider is
        not changed.
      </p>
    </ConfirmDialog>
  );
}

/** What is open over the list, and where focus returns after it. */
function useOpen() {
  const [editing, setEditing] = useState<Target>();
  const [deleting, setDeleting] = useState<Account>();
  const opener = useRef<HTMLElement | null>(null);
  const list = useRef<HTMLUListElement>(null);
  const from = <T,>(set: (value: T) => void) => {
    return (value: T) => {
      opener.current = document.activeElement as HTMLElement | null;
      set(value);
    };
  };
  return {
    editing,
    deleting,
    list,
    edit: from<Target>(setEditing),
    askDelete: from<Account>(setDeleting),
    close: () => {
      setEditing(undefined);
      setDeleting(undefined);
    },
    returnFocus: () => (opener.current?.isConnected ? opener.current : list.current),
  };
}

const intro = (host: string) =>
  `Machine identities from ${host} (client credentials). No secret is stored here. A machine never comments or decides.`;

const ONLY_YOURS = 'Register only a client you know to be one of your machines: a person’s token can appear here too.';

function List({ accounts, open }: { accounts: Account[] | undefined; open: ReturnType<typeof useOpen> }) {
  const changed = useMachinesChanged();
  const [problem, setProblem] = useState('');
  const toggle = async (account: Account) => {
    setProblem('');
    try {
      await setDisabled(account, !account.disabled);
      await changed();
    } catch (error) {
      setProblem(problemOf(error));
    }
  };
  return (
    <>
      {problem && (
        <p className="up-problem" role="alert">
          {problem}
        </p>
      )}
      <ul className="hp-list" aria-label="Service accounts" ref={open.list}>
        <li className="ac-row ac-machines ac-th" aria-hidden="true">
          <span>Name</span>
          <span>Projects</span>
          <span>Permissions</span>
          <span>Last used</span>
        </li>
        {accounts?.map((account) => (
          <Row
            key={account.id}
            account={account}
            onEdit={() => open.edit({ account })}
            onToggle={() => void toggle(account)}
            onDelete={() => open.askDelete(account)}
          />
        ))}
        {accounts?.length === 0 && <li className="ac-row dim">No service accounts yet</li>}
      </ul>
    </>
  );
}

const RegisterButton = ({ onRegister }: { onRegister: () => void }) => (
  <button type="button" className="btn primary" aria-haspopup="dialog" onClick={onRegister}>
    Register machine
  </button>
);

/** Register machine and where the machines come from, once the accounts are read. */
function Head({ data, onRegister }: { data: Accounts; onRegister: () => void }) {
  return (
    <>
      {data.enabled && (
        <div className="ac-bar">
          <RegisterButton onRegister={onRegister} />
        </div>
      )}
      {data.provider && <p className="ac-help">{intro(data.provider.host)}</p>}
    </>
  );
}

/** Off, or nothing registered and nothing refused: that alone is the page. */
function Nothing({ data, onRegister }: { data: Accounts; onRegister: () => void }) {
  if (!data.enabled)
    return (
      <Message art="noaccess" title="Service accounts are off">
        <p>Set BEETLE_DESIGN_OIDC_API_AUDIENCE, different from the web client ID, and restart Beetle Design.</p>
      </Message>
    );
  return (
    <Message art="empty" title="No service accounts yet" actions={<RegisterButton onRegister={onRegister} />}>
      <p>A machine reads and uploads. It never decides.</p>
      {data.provider && <p>{intro(data.provider.host)}</p>}
      <p>{ONLY_YOURS}</p>
    </Message>
  );
}

/** The accounts, and what tried to get in, under their heading. */
function Listed(props: {
  data: Accounts | undefined;
  machines: ComponentProps<typeof SeenList>['machines'];
  open: ReturnType<typeof useOpen>;
}) {
  const { data, open } = props;
  return (
    <>
      {data && <Head data={data} onRegister={() => open.edit({})} />}
      <List accounts={data?.accounts} open={open} />
      {data?.enabled && <SeenList machines={props.machines} onRegister={(m) => open.edit({ seen: m })} />}
    </>
  );
}

// Accounts registered before it was turned off stay listed.
const isBare = (data: Accounts, seen: number | undefined) =>
  data.accounts.length === 0 && (!data.enabled || seen === 0);

export function ServiceAccounts() {
  const accounts = useAccounts();
  const seen = useSeen();
  const open = useOpen();
  const data = accounts.data;
  const failed = accounts.error ?? seen.error;
  const machines = seen.data?.machines ?? [];
  return (
    <>
      {failed && (
        <p className="up-problem" role="alert">
          {problemOf(failed)}
        </p>
      )}
      {data && isBare(data, seen.data?.machines.length) ? (
        <Nothing data={data} onRegister={() => open.edit({})} />
      ) : (
        <Listed data={data} machines={machines} open={open} />
      )}
      {open.editing && <MachineDialog target={open.editing} returnFocus={open.returnFocus} onClose={open.close} />}
      {open.deleting && <Delete account={open.deleting} returnFocus={open.returnFocus} onClose={open.close} />}
    </>
  );
}
