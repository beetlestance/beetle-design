import { useEffect, useId, useRef, useState, type KeyboardEvent } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { Link, useNavigate } from 'react-router-dom';
import { useAccount, type Account } from '../app/account.js';
import { ApiError, deletePath } from '../app/api.js';
import { Avatar } from './Avatar.js';

/** Ends this browser's session, then Home again: on a network installation that is the sign-in page. */
function useSignOut() {
  const client = useQueryClient();
  const navigate = useNavigate();
  const [problem, setProblem] = useState('');
  const [busy, setBusy] = useState(false);
  const signOut = async () => {
    setBusy(true);
    setProblem('');
    try {
      await deletePath('/session');
      await navigate('/');
      await client.resetQueries();
    } catch (error) {
      setProblem(`Sign out did not finish: ${error instanceof ApiError ? error.message : 'try again.'}`);
    } finally {
      setBusy(false);
    }
  };
  return { signOut, problem, busy };
}

function role(account: Account): string {
  const provider = account.provider ? `signed in with ${account.provider}` : 'no sign-in on this machine';
  return `${account.kind === 'viewer' ? 'Viewer' : 'Owner of this installation'} · ${provider}`;
}

/** The account's mark: a Viewer's initials sit on the same neutral disc as the owner's. */
const markOf = (account: Account) =>
  ({ name: account.name, kind: account.kind === 'local' ? 'local' : 'owner' }) as const;

function AccountMenu({ account, id }: { account: Account; id: string }) {
  const { signOut, problem, busy } = useSignOut();
  const viewer = account.kind === 'viewer';
  return (
    <div className="account-menu" id={id} role="group" aria-label="Account">
      <div className="account-who">
        <Avatar person={markOf(account)} />
        <div>
          <b>{account.name}</b>
          {account.email && <div className="dim">{account.email}</div>}
          <div className="dim">{role(account)}</div>
          {viewer && (
            <div className="dim account-note">
              Read only. You can open every project and shared link, and export comments.
            </div>
          )}
        </div>
      </div>
      {!viewer && (
        <Link className="menu-item" to="/installation">
          Installation
        </Link>
      )}
      {account.kind !== 'local' && (
        <button type="button" className="menu-item" aria-disabled={busy} onClick={() => !busy && void signOut()}>
          Sign out
        </button>
      )}
      {problem && (
        <p className="account-problem" role="alert">
          {problem}
        </p>
      )}
    </div>
  );
}

/** The account in Home's right pill: the avatar and name, opening a menu with who is signed in,
 **Installation** (not for a Viewer) and, for a provider account, **Sign out**. Nothing shows
    without a session. */
export function AccountButton() {
  const account = useAccount().data?.account;
  const [open, setOpen] = useState(false);
  const button = useRef<HTMLButtonElement>(null);
  const area = useRef<HTMLDivElement>(null);
  const id = useId();
  useEffect(() => {
    if (!open) return undefined;
    const away = (event: PointerEvent) => {
      if (event.target instanceof Node && !area.current?.contains(event.target)) setOpen(false);
    };
    document.addEventListener('pointerdown', away);
    return () => document.removeEventListener('pointerdown', away);
  }, [open]);
  if (!account) return null;
  const onKeyDown = (event: KeyboardEvent) => {
    if (event.key !== 'Escape' || !open) return;
    event.preventDefault();
    setOpen(false);
    button.current?.focus();
  };
  return (
    // eslint-disable-next-line jsx-a11y-x/no-static-element-interactions -- Escape closes the menu from anywhere inside it
    <div className="account" ref={area} onKeyDown={onKeyDown}>
      <button
        ref={button}
        type="button"
        className="account-btn"
        aria-expanded={open}
        aria-controls={open ? id : undefined}
        onClick={() => setOpen(!open)}
      >
        <Avatar person={markOf(account)} size="sm" />
        {account.name}
      </button>
      {open && <AccountMenu account={account} id={id} />}
    </div>
  );
}
