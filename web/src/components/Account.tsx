import { useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { useNavigate } from 'react-router-dom';
import type { SessionResponse } from '@beetle-design/contracts';
import { readsOnly, runsInstallation, useAccount, type Account, type Role } from '../app/account.js';
import { ApiError, deletePath } from '../app/api.js';
import { Avatar } from './Avatar.js';
import { MenuButton, type MenuEntry } from './Menu.js';

/** Ends this browser's session, then Home again: on a network installation that is the sign-in page. */
export function useSignOut() {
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

const roleNames: Record<Role, string> = {
  owner: 'Owner of this installation',
  admin: 'Admin',
  member: 'Member',
  none: 'No access yet',
};

function roleLine(account: Account, role: Role): string {
  const provider = account.provider ? `signed in with ${account.provider}` : 'no sign-in on this machine';
  return `${roleNames[role]} · ${provider}`;
}

/** The account's mark: everyone's initials sit on the same neutral disc. */
const markOf = (account: Account) => ({ name: account.name, kind: account.kind }) as const;

/** Who is signed in, above the menu's rows. */
function Who({ session, problem }: { session: SessionResponse; problem: string }) {
  const { account, role } = session;
  const readOnly = readsOnly(session);
  return (
    <>
      <div className="account-who">
        <Avatar person={markOf(account)} />
        <div>
          <b>{account.name}</b>
          {account.email && <div className="dim">{account.email}</div>}
          <div className="dim">{roleLine(account, role)}</div>
          {readOnly && (
            <div className="dim">
              Read only. You can open the projects you see and their links, and export comments.
            </div>
          )}
        </div>
      </div>
      {problem && (
        <p className="account-problem" role="alert">
          {problem}
        </p>
      )}
    </>
  );
}

function rowsOf(session: SessionResponse, busy: boolean, signOut: () => void): MenuEntry[] {
  const runs = runsInstallation(session);
  const rows: MenuEntry[] = runs ? [{ id: 'installation', name: 'Installation', to: '/installation' }] : [];
  rows.push({ id: 'tokens', name: 'Your tokens', to: runs ? '/installation?tab=tokens' : '/tokens' });
  if (session.account.kind !== 'local')
    rows.push({
      id: 'out',
      name: 'Sign out',
      off: busy ? 'Signing out' : undefined,
      status: busy ? 'Signing out' : undefined,
      stays: true,
      onPick: signOut,
    });
  return rows;
}

/** The account in Home's right pill: the avatar and name, opening a menu with who is signed in,
 **Installation** (for the Owner and Admins), **Your tokens** and, for a provider account,
 **Sign out**. Nothing shows without a session. */
export function AccountButton() {
  const session = useAccount().data;
  const { signOut, problem, busy } = useSignOut();
  if (!session) return null;
  const { account } = session;
  return (
    <div className="account">
      <MenuButton
        className="account-btn"
        menu={{
          heading: '',
          label: `Account: ${account.name}, ${roleLine(account, session.role)}`,
          entries: rowsOf(session, busy, () => void signOut()),
          top: <Who session={session} problem={problem} />,
        }}
      >
        <Avatar person={markOf(account)} size="sm" />
        {account.name}
      </MenuButton>
    </div>
  );
}
