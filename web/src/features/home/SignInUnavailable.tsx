import { useLocation } from 'react-router-dom';
import { Chrome } from '../../components/Chrome.js';
import { Message } from '../../components/Message.js';

/** Where Try again goes: sign-in start, back to the page the visitor was opening. */
function retryHref(search: string): string {
  const back = new URLSearchParams(search).get('return_to');
  const query = back?.startsWith('/') ? `?${new URLSearchParams({ return_to: back })}` : '';
  return `/api/v1/auth/oidc/start${query}`;
}

/** Where the sign-in routes send a browser when the installation's transient state does not answer
    (`/sign-in/unavailable`). It is a plain page: no session and no API call, so it shows while the
    state is down. It names no infrastructure; the reader is someone signing in. */
export function SignInUnavailable() {
  const { search } = useLocation();
  return (
    <Chrome docs={false}>
      <main className="page">
        <Message
          art="mark"
          level={1}
          title="Sign-in is unavailable"
          role="alert"
          actions={
            <a className="btn" href={retryHref(search)}>
              Try again
            </a>
          }
        >
          <p>Try again in a moment.</p>
        </Message>
      </main>
    </Chrome>
  );
}
