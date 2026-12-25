/* What the members screens read: everyone who has signed in, the people of one organisation and
   the people with a role on one project. Emails are for these screens only. */
import { isMember, rolesIn, roleOn, standingOf, type AccessState, type User } from '../domain/access.js';

const person = (user: User) => ({
  id: user.actor,
  name: user.name,
  email: user.email,
  emailVerified: user.verified,
});

/** The person's organisations: the role on the whole of each, and how many single roles. */
function organisationsOf(state: AccessState, user: User) {
  if (user.role || user.blocked) return [];
  return state.organisations.flatMap(({ id, name }) => {
    const { role, projects } = rolesIn(state, user.actor, id);
    return role || projects.length ? [{ id, name, role, projects: projects.length }] : [];
  });
}

export function installationMember(state: AccessState, user: User, you: string) {
  return {
    ...person(user),
    status: user.blocked ? ('blocked' as const) : ('active' as const),
    installation: user.role,
    organisations: organisationsOf(state, user),
    you: user.actor === you,
    firstSeenAt: user.createdAt,
    lastSeenAt: user.signedInAt,
    sessions: state.sessions[user.actor] ?? 0,
  };
}

type InstallationMember = ReturnType<typeof installationMember>;

/** No access yet, the Owner, installation Admins, everyone else, the blocked. */
function placeOf({ status, installation, organisations }: InstallationMember): number {
  if (status === 'blocked') return 4;
  if (installation) return installation === 'owner' ? 1 : 2;
  return organisations.length ? 3 : 0;
}

/** Those with no access yet newest first; every other group oldest first. */
function byPlace(a: InstallationMember, b: InstallationMember): number {
  const place = placeOf(a) - placeOf(b);
  if (place !== 0) return place;
  const older = a.firstSeenAt.localeCompare(b.firstSeenAt);
  return placeOf(a) === 0 ? -older : older;
}

/** Everyone who has signed in. */
export const installationMembers = (state: AccessState, you: string) =>
  state.users.map((user) => installationMember(state, user, you)).sort(byPlace);

export function organisationMember(state: AccessState, organisation: string, user: User, you: string) {
  const { role, projects } = user.role
    ? { role: 'admin' as const, projects: [] }
    : rolesIn(state, user.actor, organisation);
  return {
    ...person(user),
    installation: user.role,
    role,
    projects,
    you: user.actor === you,
    lastSeenAt: user.signedInAt,
  };
}

const rank = ({ role }: User) => (role === 'owner' ? 0 : role === 'admin' ? 1 : 2);

/** The Owner, installation Admins, then everyone with a role in the organisation. */
export const organisationMembers = (state: AccessState, organisation: string, you: string) =>
  state.users
    .filter((user) => !user.blocked && (user.role !== null || isMember(state, user.actor, organisation)))
    .sort((a, b) => rank(a) - rank(b))
    .map((user) => organisationMember(state, organisation, user, you));

function projectMember(state: AccessState, project: string, user: User, you: string) {
  const standing = standingOf(state, user);
  const role = standing && roleOn(standing, project);
  if (!role) return [];
  const organisation = state.projects.find((p) => p.id === project)?.organisation ?? '';
  const own = state.grants.find((g) => g.holder === user.actor && g.project === project)?.role;
  return [
    {
      ...person(user),
      installation: user.role,
      organisationRole: standing.organisations.get(organisation) ?? null,
      projectRole: user.role ? null : (own ?? null),
      role,
      you: user.actor === you,
    },
  ];
}

/** Everyone with a role on the project, and the role that applies. */
export const projectMembers = (state: AccessState, project: string, you: string) =>
  [...state.users].sort((a, b) => rank(a) - rank(b)).flatMap((user) => projectMember(state, project, user, you));
