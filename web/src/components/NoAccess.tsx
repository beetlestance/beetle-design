/* A person who has signed in and has no role yet: who they are, what to do, and Sign out. */
import type { SessionResponse } from '@beetle-design/contracts';
import { useSignOut } from './Account.js';
import { Avatar } from './Avatar.js';
import { Chrome } from './Chrome.js';
import { Message } from './Message.js';

export function NoAccess({ account }: { account: SessionResponse['account'] }) {
  const { signOut, problem, busy } = useSignOut();
  return (
    <Chrome>
      <main className="page">
        <Message
          art={<Avatar person={{ name: account.name, kind: account.kind }} />}
          level={1}
          title={account.name}
          actions={
            <button type="button" className="btn" aria-disabled={busy} onClick={() => !busy && void signOut()}>
              Sign out
            </button>
          }
        >
          {account.email && <p>{account.email}</p>}
          <p>You have no access yet. Ask an Admin to give you a role.</p>
          {problem && (
            <p className="up-problem" role="alert">
              {problem}
            </p>
          )}
        </Message>
      </main>
    </Chrome>
  );
}
