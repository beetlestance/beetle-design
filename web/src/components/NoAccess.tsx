/* A person who has signed in and has no role yet: who they are, what to do, and Sign out. */
import type { SessionResponse } from '@beetle-design/contracts';
import { useSignOut } from './Account.js';
import { Avatar } from './Avatar.js';
import { Chrome } from './Chrome.js';

export function NoAccess({ account }: { account: SessionResponse['account'] }) {
  const { signOut, problem, busy } = useSignOut();
  return (
    <Chrome>
      <main className="page">
        <section className="no-access" aria-labelledby="no-access-name">
          <Avatar person={{ name: account.name, kind: account.kind }} />
          <h1 id="no-access-name">{account.name}</h1>
          {account.email && <p className="no-access-mail">{account.email}</p>}
          <p>You have no access yet. Ask an Admin to give you a role.</p>
          <button type="button" className="btn" aria-disabled={busy} onClick={() => !busy && void signOut()}>
            Sign out
          </button>
          {problem && (
            <p className="up-problem" role="alert">
              {problem}
            </p>
          )}
        </section>
      </main>
    </Chrome>
  );
}
