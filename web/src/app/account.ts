import { useQuery } from '@tanstack/react-query';
import { useParams } from 'react-router-dom';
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

/** Where agents and other programs connect: the installation's own address for them when it has
    one, else the address given. */
export function useProgramOrigin(origin: string): string {
  return useAccount().data?.mcpOrigin ?? origin;
}

export type ProjectRole = SessionResponse['projects'][number]['role'];

/** Whether the session is the Owner's or an Admin's: the installation's own pages and every project. */
export const runsInstallation = (session: SessionResponse | undefined): boolean =>
  session?.role === 'owner' || session?.role === 'admin';

/** The role that applies on a project: the installation's, else the effective one the session names. */
export function roleOn(session: SessionResponse | undefined, project: string): ProjectRole | undefined {
  if (!session) return undefined;
  if (runsInstallation(session)) return 'admin';
  return session.projects.find((found) => found.id === project)?.role;
}

export type Organisation = SessionResponse['organisations'][number];

/** Whether this person may add a project somewhere: the installation, or an organisation's Admin. */
export const addsProjects = (session: SessionResponse | undefined): boolean =>
  runsInstallation(session) || (session?.organisations.some((o) => o.role === 'admin') ?? false);

/** A member whose every role is Viewer: nothing they see can be written to. */
export const readsOnly = (session: SessionResponse): boolean => {
  if (session.role !== 'member') return false;
  const held = [...session.organisations, ...session.projects].map((found) => found.role);
  return held.some((role) => role === 'viewer') && held.every((role) => role === 'viewer' || role === null);
};

/** The signed-in person's role on the route's project. Unknown while the session loads. */
export function useProjectRole(): ProjectRole | undefined {
  const { project } = useParams();
  const session = useAccount().data;
  return project ? roleOn(session, project) : undefined;
}

/** Whether this person is a Viewer of the route's project: read only (decision 022). Unknown while
    the session loads; the installation refuses a Viewer's writes whatever the page shows. */
export function useReadOnly(): boolean {
  return useProjectRole() === 'viewer';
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
