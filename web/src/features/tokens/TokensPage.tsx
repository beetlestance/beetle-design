/* /tokens: anyone's own personal access tokens, from the account menu (decision 022, stage 3),
   and how to connect an agent with one. The page's own address is the installation's. */
import { signInCode, useAccount } from '../../app/account.js';
import { Banner } from '../../components/Banner.js';
import { Chrome } from '../../components/Chrome.js';
import { ConnectAgent } from '../../components/ConnectAgent.js';
import { SignIn } from '../../components/SignIn.js';
import { Tokens } from './Tokens.js';

export function TokensPage() {
  const account = useAccount();
  const signIn = signInCode(account.error);
  return (
    <Chrome account={!signIn} docs={!signIn}>
      <main className="page installation">
        {signIn ? (
          <SignIn ended={signIn === 'session_ended'} />
        ) : (
          <>
            <div className="home-head">
              <h1>Tokens</h1>
            </div>
            {account.data && (
              <>
                <Tokens />
                <div className="hp-list settings">
                  <ConnectAgent origin={window.location.origin} createToken="Create a token above" />
                </div>
              </>
            )}
          </>
        )}
      </main>
      {account.isError && !signIn && (
        <Banner
          tone="fail"
          action={
            <button type="button" className="btn ghost" onClick={() => void account.refetch()}>
              Retry
            </button>
          }
        >
          Beetle Design is not answering
        </Banner>
      )}
    </Chrome>
  );
}
