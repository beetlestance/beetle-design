import { useQuery } from '@tanstack/react-query';
import { checkSessionResponse, type SessionResponse } from '@beetle-design/contracts';
import { ApiError, getJson } from './api.js';

export type Account = SessionResponse['account'];
export type Role = SessionResponse['role'];

/** This browser's session and the account it belongs to; on loopback a session starts if there is none. */
export function useAccount() {
  return useQuery({
    queryKey: ['session'],
    queryFn: () => getJson('/session', checkSessionResponse),
    staleTime: 60_000,
    retry: false,
  });
}

/** Whether this browser's session is a Viewer's: read only (decision 022). Unknown while the session
    loads; the installation refuses a Viewer's writes whatever the page shows. */
export function useReadOnly(): boolean {
  return useAccount().data?.role === 'viewer';
}

/** The answers that mean this browser must sign in: none yet, or the session ended. */
export const signInCode = (error: unknown): 'oidc_required' | 'session_ended' | undefined =>
  error instanceof ApiError && (error.code === 'oidc_required' || error.code === 'session_ended')
    ? error.code
    : undefined;

/** A session that ended while a page was open (signed out elsewhere, expired, or access removed)
    goes to the sign-in card, which says so and comes back here after sign-in. */
export function onSessionEnded(error: unknown): void {
  if (signInCode(error) !== 'session_ended') return;
  const here = new URL(window.location.href);
  if (here.searchParams.get('sign_in') === 'session_ended') return;
  const back = here.pathname + here.search + here.hash;
  const query = new URLSearchParams({ sign_in: 'session_ended' });
  if (back !== '/') query.set('return_to', back);
  window.location.assign(`/?${query.toString()}`);
}
