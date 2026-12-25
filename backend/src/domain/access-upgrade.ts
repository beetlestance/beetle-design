/* The one-time upgrade to organisations: what each person could reach under access rules, grants on
   "every project" and per-project rows, written as roles on the first organisation and on single
   projects. Nobody gains anything:

   - a role on every project becomes that role on the organisation;
   - unless a project was taken away from them (a `none` row), which the organisation's role cannot
     express, because the higher role wins: they get chosen projects, without that one, and no
     longer get later projects by themselves;
   - a rule's roles become the person's own for those who have signed in; rules nobody used are
     dropped;
   - the Owner, installation Admins and the blocked keep no grants. */
import { normaliseEmail } from './access-entries.js';
import { highest, type Grant, type OrganisationGrant, type ProjectRole } from './access.js';

export interface FormerRule {
  id: string;
  kind: 'email' | 'domain';
  value: string;
}

export interface FormerGrant {
  holder: string;
  /** Empty: every project. */
  project: string;
  role: ProjectRole | 'none';
}

export interface FormerUser {
  actor: string;
  email: string | null;
  role: 'owner' | 'admin' | null;
  own: boolean;
  blocked: boolean;
}

export interface FormerAccess {
  users: FormerUser[];
  rules: FormerRule[];
  grants: FormerGrant[];
  projects: string[];
}

export interface UpgradedAccess {
  grants: Grant[];
  organisationGrants: OrganisationGrant[];
}

/** The rows that spoke for a person: their own alone when their role was set on them, else the
    rule's (the exact email's before the domain's) with their per-project ones in their place. */
function rowsOf(former: FormerAccess, user: FormerUser): FormerGrant[] {
  const mine = former.grants.filter((grant) => grant.holder === user.actor);
  if (user.own) return mine;
  const email = user.email ? normaliseEmail(user.email) : undefined;
  if (!email) return mine;
  const domain = email.slice(email.lastIndexOf('@') + 1);
  const rule =
    former.rules.find((r) => r.kind === 'email' && r.value === email) ??
    former.rules.find((r) => r.kind === 'domain' && r.value === domain);
  const replaced = new Set(mine.map((grant) => grant.project));
  const ruled = rule ? former.grants.filter((g) => g.holder === rule.id && !replaced.has(g.project)) : [];
  return [...ruled, ...mine];
}

function upgradedFor(former: FormerAccess, user: FormerUser, organisation: string): UpgradedAccess {
  const rows = rowsOf(former, user);
  const exists = new Set(former.projects);
  const every = highest(rows.flatMap((g) => (g.project === '' && g.role !== 'none' ? [g.role] : [])));
  const own = new Map(
    rows.flatMap((g) => (g.role !== 'none' && exists.has(g.project) ? [[g.project, g.role] as const] : [])),
  );
  const taken = new Set(rows.flatMap((g) => (g.role === 'none' && exists.has(g.project) ? [g.project] : [])));
  const holder = user.actor;
  const single = (project: string, role: ProjectRole): Grant => ({ holder, project, role });
  if (every && taken.size === 0)
    return {
      organisationGrants: [{ holder, organisation, role: every }],
      grants: [...own].map(([project, role]) => single(project, role)),
    };
  const chosen = former.projects.flatMap((project) => {
    const role = taken.has(project) ? null : highest([every, own.get(project)]);
    return role ? [single(project, role)] : [];
  });
  return { organisationGrants: [], grants: chosen };
}

export function upgradeAccess(former: FormerAccess, organisation: string): UpgradedAccess {
  const upgraded = former.users
    .filter((user) => user.role === null && !user.blocked)
    .map((user) => upgradedFor(former, user, organisation));
  return {
    grants: upgraded.flatMap((u) => u.grants),
    organisationGrants: upgraded.flatMap((u) => u.organisationGrants),
  };
}
