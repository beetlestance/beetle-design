import { useLocation } from 'react-router-dom';
import { PanesMark } from './PanesMark.js';

export function SignInLink() {
  const location = useLocation();
  const query = new URLSearchParams({ return_to: location.pathname + location.search + location.hash });
  return (
    <a className="btn" href={`/api/v1/auth/oidc/start?${query}`}>
      Sign in
    </a>
  );
}

export function SignIn() {
  return (
    <section className="first-run" aria-labelledby="sign-in-title">
      <PanesMark size={44} />
      <h1 id="sign-in-title">Sign in to Beetle Design</h1>
      <SignInLink />
    </section>
  );
}
