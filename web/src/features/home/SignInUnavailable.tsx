import { useState } from 'react';
import { useLocation } from 'react-router-dom';
import { Chrome } from '../../components/Chrome.js';
import { PanesMark } from '../../components/PanesMark.js';

const knownCode = /^[a-z_]{1,40}$/;

/** The browser's local date and time, such as "18 Dec 2026, 15:42". */
const localTime = (when: Date) =>
  when.toLocaleString('en-GB', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  });

/** Where Try again goes: sign-in start, back to the page the visitor was opening. */
function retryHref(search: string): string {
  const back = new URLSearchParams(search).get('return_to');
  const query = back?.startsWith('/') ? `?${new URLSearchParams({ return_to: back })}` : '';
  return `/api/v1/auth/oidc/start${query}`;
}

/** Where the sign-in routes send a browser when the installation's transient state does not answer
    (`/sign-in/unavailable?code=state_unavailable`). It is a plain page: no session and no API call,
    so it shows while the state is down. It names no infrastructure; the reader is someone signing in. */
export function SignInUnavailable() {
  const { search } = useLocation();
  const [seen] = useState(() => new Date());
  const given = new URLSearchParams(search).get('code');
  const code = given && knownCode.test(given) ? given : 'state_unavailable';
  return (
    <Chrome>
      <main className="page">
        <section className="sign-in" aria-labelledby="sign-in-title" role="alert">
          <PanesMark size={44} />
          <h1 id="sign-in-title">Sign-in is unavailable</h1>
          <p className="lead">
            This installation can’t reach its session store right now. Try again in a minute, or tell whoever runs it if
            this keeps happening.
          </p>
          <a className="btn sign-in-btn" href={retryHref(search)}>
            Try again
          </a>
          <p className="quiet sign-in-detail">
            <span className="sign-in-status" aria-hidden="true" />
            {code} · 503 · {localTime(seen)}
          </p>
        </section>
      </main>
    </Chrome>
  );
}
