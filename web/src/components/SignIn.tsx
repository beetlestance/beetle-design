import type { ReactNode } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useLocation } from 'react-router-dom';
import { checkSignInResponse, type SignInResponse } from '@beetle-design/contracts';
import { getJson } from '../app/api.js';
import { PanesMark } from './PanesMark.js';

/** The provider's host, the session length and whether there is an owner yet, read before anyone signs in. */
function useSignIn() {
  return useQuery({
    queryKey: ['sign-in'],
    queryFn: () => getJson('/auth/oidc', checkSignInResponse),
    staleTime: Infinity,
    retry: false,
  });
}

/** Why the last sign-in did not finish, as the backend's redirect names it. */
type Problem = 'busy' | 'unavailable' | 'expired' | 'failed' | 'unverified' | 'not_owner';
const problems: readonly string[] = ['busy', 'unavailable', 'expired', 'failed', 'unverified', 'not_owner'];

/** Where sign-in starts; it comes back to the page it left, or to the one a refused sign-in names. */
function useStart(again = false) {
  const location = useLocation();
  const params = new URLSearchParams(location.search);
  const back = params.get('return_to');
  params.delete('sign_in');
  params.delete('return_to');
  const here = location.pathname + (params.size ? `?${params}` : '') + location.hash;
  const query = new URLSearchParams({ return_to: back?.startsWith('/') ? back : here });
  if (again) query.set('prompt', 'login');
  return `/api/v1/auth/oidc/start?${query}`;
}

function useProblem(): Problem | undefined {
  const found = new URLSearchParams(useLocation().search).get('sign_in');
  return found && problems.includes(found) ? (found as Problem) : undefined;
}

export function SignInLink() {
  return (
    <a className="btn" href={useStart()}>
      Sign in
    </a>
  );
}

interface Card {
  title: string;
  lead: ReactNode;
  action: string;
  foot?: ReactNode;
  bad?: boolean;
  again?: boolean;
}

const variable = <code>BEETLE_DESIGN_OIDC_OWNER_EMAIL</code>;

/** The card for a sign-in that did not finish. Emails are never in the address, so none is shown. */
function problemCard(problem: Problem, host: string | undefined): Card {
  // A host name stays lower case; only the fallback words take a capital at the start of a sentence.
  const provider = host ?? 'the sign-in provider';
  const Provider = host ?? 'The sign-in provider';
  const retry = { action: 'Sign in again', bad: true };
  switch (problem) {
    case 'unverified':
      return {
        ...retry,
        title: 'Email not verified',
        lead: `${Provider} did not confirm that the owner’s email is verified, so this installation still has no owner.`,
        foot: `Verify the email with ${provider}, then sign in again. Nothing was saved.`,
      };
    case 'not_owner':
      return {
        title: 'Only the owner can sign in',
        lead: 'The account you signed in with is not the owner of this installation. Only the owner can sign in for now. Ask them to share what you need another way.',
        action: 'Use another account',
        foot: 'Links to comments and cases open only for the owner until Viewers arrive. Nothing was saved and no session started.',
        bad: true,
        again: true,
      };
    case 'expired':
      return {
        ...retry,
        title: 'Sign-in expired',
        lead: 'A sign-in must finish within 5 minutes, in the browser that started it.',
      };
    case 'failed':
      return {
        ...retry,
        title: 'Sign-in did not finish',
        lead: `${Provider} did not complete the sign-in. Nothing was saved.`,
      };
    case 'unavailable':
      return {
        ...retry,
        title: `${Provider} is not answering`,
        lead: 'The sign-in provider could not be reached. Try again in a minute.',
      };
    case 'busy':
      return { ...retry, title: 'Too many sign-in attempts', lead: 'Wait a minute, then sign in again.' };
  }
}

function card(info: SignInResponse | undefined, problem: Problem | undefined): Card {
  const host = window.location.host;
  if (problem) return problemCard(problem, info?.provider);
  if (!info)
    return {
      title: 'Sign in to Beetle Design',
      lead: `${host} · for the owner of this installation.`,
      action: 'Sign in',
    };
  if (!info.owned)
    return {
      title: 'Set up the owner',
      lead: <>This installation has no owner yet. Sign in with the email set in {variable}.</>,
      action: `Sign in with ${info.provider}`,
      foot: `${info.provider} must report the email as verified. The first sign-in makes that account the owner.`,
    };
  return {
    title: 'Sign in to Beetle Design',
    lead: `${host} · for the owner of this installation, with ${info.provider}.`,
    action: `Sign in with ${info.provider}`,
    foot: `Your session lasts ${info.sessionHours} hours.`,
  };
}

/** The sign-in card of a network installation: who may sign in, with which provider, and for how long;
    or, after a sign-in that did not finish, why, and what to do next. */
export function SignIn() {
  const problem = useProblem();
  const shown = card(useSignIn().data, problem);
  const href = useStart(shown.again);
  return (
    <section className="sign-in" aria-labelledby="sign-in-title">
      <PanesMark size={44} />
      <h1 id="sign-in-title">{shown.title}</h1>
      <p className="lead">
        {shown.bad && <span className="sign-in-dot" aria-hidden="true" />}
        {shown.lead}
      </p>
      <a className={shown.bad ? 'btn ghost sign-in-btn' : 'btn sign-in-btn'} href={href}>
        {shown.action}
      </a>
      {shown.foot && <p className="quiet">{shown.foot}</p>}
    </section>
  );
}
