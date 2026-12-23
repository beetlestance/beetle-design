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

/** Why the last sign-in did not finish, as the backend's redirect names it, or that the session
    ended while a page was open. */
type Problem = 'busy' | 'unavailable' | 'expired' | 'failed' | 'email_unverified' | 'not_allowed' | 'session_ended';
const problems: readonly string[] = [
  'busy',
  'unavailable',
  'expired',
  'failed',
  'email_unverified',
  'not_allowed',
  'session_ended',
];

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

interface Card {
  title: string;
  lead: ReactNode;
  action: string;
  foot?: ReactNode;
  bad?: boolean;
  again?: boolean;
}

const variable = <code>BEETLE_DESIGN_OIDC_OWNER_EMAIL</code>;

/** An unverified email: the owner's before there is an owner, else a Viewer's. */
function unverified(info: SignInResponse | undefined, provider: string, Provider: string): Card {
  const retry = { action: 'Sign in again', bad: true };
  if (info && !info.owned)
    return {
      ...retry,
      title: 'Email not verified',
      lead: `${Provider} did not confirm that the owner’s email is verified, so this installation still has no owner.`,
      foot: `Verify the email with ${provider}, then sign in again. Nothing was saved.`,
    };
  return {
    ...retry,
    title: 'Email not verified',
    lead: `${Provider} did not confirm that the email of the account you signed in with is verified. Viewers are let in by email, so it must be.`,
    foot: `Verify the email with ${provider}, then sign in again. No session started.`,
  };
}

/** Who this installation lets in: a refused account, or a session that ended. */
function accessCard(problem: Problem, info: SignInResponse | undefined): Card | undefined {
  const provider = info?.provider ?? 'the sign-in provider';
  const Provider = info?.provider ?? 'The sign-in provider';
  switch (problem) {
    case 'email_unverified':
      return unverified(info, provider, Provider);
    case 'not_allowed':
      return {
        title: 'No access to this installation',
        lead: 'The account you signed in with is not the owner and is not allowed as a Viewer.',
        action: 'Use another account',
        foot: 'Ask the owner of this installation to add your email or your domain. Nothing was saved and no session started.',
        bad: true,
        again: true,
      };
    case 'session_ended':
      return {
        title: 'Your session ended',
        lead: `Sessions last ${info?.sessionHours ?? 8} hours, and end at once if the owner removes your access.`,
        action: 'Sign in again',
        foot: 'If your access was removed, signing in will say so.',
      };
    default:
      return undefined;
  }
}

/** The card for a sign-in that did not finish, or a session that ended. The page is public: it
    names no email, project or case. */
function problemCard(problem: Problem, info: SignInResponse | undefined): Card {
  const access = accessCard(problem, info);
  if (access) return access;
  // A host name stays lower case; only the fallback words take a capital at the start of a sentence.
  const Provider = info?.provider ?? 'The sign-in provider';
  const retry = { action: 'Sign in again', bad: true };
  switch (problem) {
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
    default:
      return { ...retry, title: 'Too many sign-in attempts', lead: 'Wait a minute, then sign in again.' };
  }
}

type Link = boolean | 'app';

/** Opening a shared link while signed out: sign-in comes back to it. */
function linkCard(info: SignInResponse, host: string): Card {
  return {
    title: 'Sign in to open this link',
    lead: `The link opens a review on ${host}. Sign in with ${info.provider} and it opens straight after.`,
    action: `Sign in with ${info.provider}`,
    foot: 'Only the owner and the people they allow can open it.',
  };
}

/** An MCP client asked to sign in: sign-in comes back to the consent screen. */
function appCard(info: SignInResponse, host: string): Card {
  return {
    title: 'Sign in to connect an app',
    lead: `An app asks to use ${host} as you. Sign in with ${info.provider}; you then choose what it may do.`,
    action: `Sign in with ${info.provider}`,
    foot: 'Nothing is shared until you approve it.',
  };
}

function card(info: SignInResponse | undefined, problem: Problem | undefined, link: Link): Card {
  const host = window.location.host;
  if (problem) return problemCard(problem, info);
  if (!info)
    return {
      title: 'Sign in to Beetle Design',
      lead: `${host} · for the owner and the Viewers they allow.`,
      action: 'Sign in',
    };
  if (!info.owned)
    return {
      title: 'Set up the owner',
      lead: <>This installation has no owner yet. Sign in with the email set in {variable}.</>,
      action: `Sign in with ${info.provider}`,
      foot: `${info.provider} must report the email as verified. The first sign-in makes that account the owner.`,
    };
  if (link === 'app') return appCard(info, host);
  if (link) return linkCard(info, host);
  return {
    title: 'Sign in to Beetle Design',
    lead: `${host} · for the owner and the Viewers they allow, with ${info.provider}.`,
    action: `Sign in with ${info.provider}`,
    foot: `Viewers open every project and shared link, read only. Your session lasts ${info.sessionHours} hours.`,
  };
}

/** The sign-in card of a network installation: who may sign in, with which provider, and for how long;
    or, after a sign-in that did not finish or a session that ended, why, and what to do next. `ended`
    when the installation said this browser's session ended; `link` on a shared link, or `'app'` on
    the way to the consent screen. */
export function SignIn({ ended = false, link = false }: { ended?: boolean; link?: Link }) {
  const problem = useProblem() ?? (ended ? 'session_ended' : undefined);
  const shown = card(useSignIn().data, problem, link);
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
