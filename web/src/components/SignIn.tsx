import { useQuery } from '@tanstack/react-query';
import { useLocation } from 'react-router-dom';
import { checkSignInResponse } from '@beetle-design/contracts';
import { getJson } from '../app/api.js';
import { PanesMark } from './PanesMark.js';

/** The provider's host and the session length, read before anyone signs in. */
function useSignIn() {
  return useQuery({
    queryKey: ['sign-in'],
    queryFn: () => getJson('/auth/oidc', checkSignInResponse),
    staleTime: Infinity,
    retry: false,
  });
}

/** Where sign-in starts; it comes back to the page it left. */
function useStart() {
  const location = useLocation();
  const query = new URLSearchParams({ return_to: location.pathname + location.search + location.hash });
  return `/api/v1/auth/oidc/start?${query}`;
}

export function SignInLink() {
  return (
    <a className="btn" href={useStart()}>
      Sign in
    </a>
  );
}

/** The sign-in card of a network installation: who may sign in, with which provider, and for how long. */
export function SignIn() {
  const href = useStart();
  const info = useSignIn().data;
  const host = window.location.host;
  return (
    <section className="sign-in" aria-labelledby="sign-in-title">
      <PanesMark size={44} />
      <h1 id="sign-in-title">Sign in to Beetle Design</h1>
      <p className="lead">
        {info
          ? `${host} · for the owner of this installation, with ${info.provider}.`
          : `${host} · for the owner of this installation.`}
      </p>
      <a className="btn sign-in-btn" href={href}>
        {info ? `Sign in with ${info.provider}` : 'Sign in'}
      </a>
      {info && <p className="quiet">Your session lasts {info.sessionHours} hours.</p>}
    </section>
  );
}
