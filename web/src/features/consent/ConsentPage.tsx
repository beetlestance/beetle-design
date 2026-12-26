import '../../styles/consent.css';
/* /consent: where an MCP client's sign-in asks the person. Without a session the sign-in card
   comes first and returns here; a local installation's Owner is signed in already. */
import { useSearchParams } from 'react-router-dom';
import { ApiError } from '../../app/api.js';
import { signInCode, useAccount } from '../../app/account.js';
import { Chrome } from '../../components/Chrome.js';
import { Message } from '../../components/Message.js';
import { SignIn } from '../../components/SignIn.js';
import { problemOf } from '../installation/member-data.js';
import { ConsentCard } from './ConsentCard.js';
import { useConsent } from './data.js';

/** The request is gone (answered or expired), or the installation did not answer. */
function Failed({ error, retry }: { error: unknown; retry: () => void }) {
  const over = error instanceof ApiError && (error.status === 404 || error.status === 400);
  if (over)
    return (
      <Message art="quiet" level={1} title="This sign-in is over" role="alert">
        <p>Start again from the app.</p>
      </Message>
    );
  return (
    <Message
      art="noload"
      level={1}
      title="Beetle Design is not answering"
      role="alert"
      actions={
        <button type="button" className="btn" onClick={retry}>
          Retry
        </button>
      }
    >
      <p>{problemOf(error)}</p>
    </Message>
  );
}

function Content({ request }: { request: string }) {
  const account = useAccount();
  const consent = useConsent(request, account.isSuccess);
  const error = account.error ?? consent.error;
  const signIn = signInCode(error);
  if (signIn) return <SignIn ended={signIn === 'session_ended'} link="app" />;
  if (error) return <Failed error={error} retry={() => void (account.isError ? account : consent).refetch()} />;
  if (!account.data || !consent.data) return null;
  return <ConsentCard request={request} consent={consent.data} person={account.data.account.name} />;
}

export function ConsentPage() {
  const [params] = useSearchParams();
  return (
    <Chrome docs={false}>
      <main className="page">
        <Content request={params.get('request') ?? ''} />
      </main>
    </Chrome>
  );
}
