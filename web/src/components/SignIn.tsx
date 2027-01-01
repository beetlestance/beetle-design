import type { ReactNode } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useLocation } from 'react-router-dom';
import { checkSignInResponse, type SignInResponse } from '@beetle-design/contracts';
import { getJson, SIGN_OUT } from '../app/api.js';
import { useBrowserZoom } from '../features/review/usePinch.js';
import { Message } from './Message.js';

/** The provider's name and whether there is an owner yet, read before anyone signs in. */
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
function useStart() {
  const location = useLocation();
  const params = new URLSearchParams(location.search);
  const back = params.get('return_to');
  params.delete('sign_in');
  params.delete('return_to');
  const here = location.pathname + (params.size ? `?${params}` : '') + location.hash;
  const query = new URLSearchParams({ return_to: back?.startsWith('/') ? back : here });
  return `/api/v1/auth/oidc/start?${query}`;
}

function useProblem(): Problem | undefined {
  const found = new URLSearchParams(useLocation().search).get('sign_in');
  return found && problems.includes(found) ? (found as Problem) : undefined;
}

interface Card {
  title: string;
  /** One line, only where it tells a person something they need. */
  lead?: ReactNode;
  action: string;
  /** The account has to leave the provider first. */
  again?: boolean;
}

/** The owner's email the provider did not vouch for, while there is no owner yet. */
function unverified(Provider: string): Card {
  return {
    title: 'Email not verified',
    lead: `${Provider} did not confirm that the owner’s email is verified.`,
    action: 'Use another account',
    again: true,
  };
}

/** An account that may not sign in: blocked, or not the one named to own a new installation. */
function refused(info: SignInResponse | undefined): Card {
  return {
    title: 'No access to this installation',
    lead:
      info?.owned === false
        ? 'This installation has no owner yet, and the account you signed in with is not the one named to own it.'
        : 'The account you signed in with is blocked here.',
    action: 'Use another account',
    again: true,
  };
}

/** The card for a sign-in that did not finish, or a session that ended. The page is public: it
    names no email, project or case. */
function problemCard(problem: Problem, info: SignInResponse | undefined): Card {
  // A host name stays lower case; only the fallback words take a capital at the start of a sentence.
  const Provider = info?.provider ?? 'The sign-in provider';
  const action = 'Sign in again';
  switch (problem) {
    case 'email_unverified':
      return unverified(Provider);
    case 'not_allowed':
      return refused(info);
    case 'session_ended':
      return { title: 'Your session ended', action };
    case 'expired':
      return { title: 'Sign-in expired', lead: 'The sign-in took too long.', action };
    case 'failed':
      return { title: 'Sign-in did not finish', lead: 'Start again from here.', action };
    case 'unavailable':
      return { title: `${Provider} is not answering`, lead: 'Try again in a moment.', action };
    default:
      return { title: 'Too many sign-in attempts', lead: 'Wait a minute, then sign in again.', action };
  }
}

type Link = boolean | 'app';

function card(info: SignInResponse | undefined, problem: Problem | undefined, link: Link): Card {
  const host = window.location.host;
  if (problem) return problemCard(problem, info);
  if (!info) return { title: 'Sign in to Beetle Design', lead: host, action: 'Sign in' };
  const action = `Sign in with ${info.provider}`;
  if (!info.owned)
    return { title: 'Set up the owner', lead: 'Sign in with the email set in BEETLE_DESIGN_OIDC_OWNER_EMAIL.', action };
  // An MCP client asked to sign in: sign-in comes back to the consent screen.
  if (link === 'app')
    return { title: 'Sign in to connect an app', lead: 'Nothing is shared until you approve it.', action };
  // Opening a shared link while signed out: sign-in comes back to it.
  if (link) return { title: 'Sign in to open this link', lead: host, action };
  return { title: 'Sign in to Beetle Design', lead: host, action };
}

/** The sign-in page of a network installation, or, after a sign-in that did not finish or a session
    that ended, why and what to do next. `ended` when the installation said this browser's session
    ended; `link` on a shared link, or `'app'` on the way to the consent screen. */
export function SignIn({ ended = false, link = false }: { ended?: boolean; link?: Link }) {
  const problem = useProblem() ?? (ended ? 'session_ended' : undefined);
  const shown = card(useSignIn().data, problem, link);
  const start = useStart();
  // Sign-in is an ordinary page, though it can stand where a workbench view would.
  useBrowserZoom();
  return (
    <Message
      className="sign-card"
      art="mark"
      level={1}
      title={shown.title}
      actions={
        <a className="btn" href={shown.again ? SIGN_OUT : start}>
          {shown.action}
        </a>
      }
    >
      {shown.lead && <p>{shown.lead}</p>}
    </Message>
  );
}
