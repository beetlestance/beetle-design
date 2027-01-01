/* What each API route needs (decision 022, stage 3): a permission, where it applies and which token
   permission admits a personal access token. Every route the server registers must be declared
   here: registering one that is not fails at startup, so no route is reachable by default. `public`
   routes need no session (health and sign-in); `signed-in` ones any session. A permission is
   checked on the installation, on the route's `:project`, or by the route itself (`route`: lists
   that show only what the caller sees, and uploads and imports, whose project is in the request).
   A token is checked against its person's role like a session, and a service account against the
   same token permissions (it has read, upload and edit designs at most, and no role); neither
   reaches members, organisations, tokens, service accounts, settings, sessions, removal or the audit
   list. */
import type { FastifyInstance } from 'fastify';
import { administers, allows, roleOn, runsInstallation, sees, type Need, type Standing } from '../../domain/access.js';
import type { TokenPermission } from '../../domain/tokens.js';

export interface Declaration {
  permission: 'public' | 'signed-in' | Need;
  scope: 'none' | 'installation' | 'organisation' | 'project' | 'route';
  /** The token permission that admits a token; false: sessions only. */
  token: TokenPermission | false;
}

const declare = (
  permission: Declaration['permission'],
  scope: Declaration['scope'],
  token: Declaration['token'] = false,
): Declaration => ({ permission, scope, token });

const open = declare('public', 'none');
const signedIn = declare('signed-in', 'none');
const admin = declare('manage', 'installation');
const read = declare('read', 'project', 'read');
const judge = declare('judge', 'project', 'comment');
const edit = declare('write', 'project', 'edit_designs');
// Marking a comment fixed: a comment's step, for someone who may edit there.
const fix = declare('write', 'project', 'comment');
const manage = declare('manage', 'project');
const lead = declare('manage', 'organisation');
const upload = declare('write', 'route', 'upload');

const project = '/api/v1/projects/:project';
const design = `${project}/design`;
const uploads = '/api/v1/uploads/:upload';
const organisation = '/api/v1/organisations/:organisation';

/** `METHOD path`, with the path as Fastify registers it. A HEAD route is its GET's. */
export const routeAccess: Readonly<Record<string, Declaration>> = {
  // MCP: POST takes a token or a service account only, and every tool call is checked again as the
  // API request it makes; GET and DELETE only answer 405.
  'POST /mcp': declare('signed-in', 'none', 'read'),
  'GET /mcp': open,
  'DELETE /mcp': open,
  // MCP sign-in: discovery and the OAuth endpoints are public and grant nothing by themselves.
  'GET /.well-known/oauth-protected-resource': open,
  'GET /.well-known/oauth-protected-resource/mcp': open,
  'GET /.well-known/oauth-authorization-server': open,
  'POST /oauth/register': open,
  'GET /oauth/authorize': open,
  'POST /oauth/token': open,
  // The consent screen: a signed-in person answers for themselves, never a token.
  'GET /api/v1/oauth/requests/:id': signedIn,
  'POST /api/v1/oauth/requests/:id': signedIn,
  // The agent skill: instructions for agents, no project data.
  'GET /api/v1/agent-skill': declare('signed-in', 'none', 'read'),
  // The command: public code, no project data, so it can be fetched before signing in.
  'GET /api/v1/cli': open,
  'GET /api/v1/health': open,
  'GET /api/v1/auth/oidc': open,
  'GET /api/v1/auth/oidc/start': open,
  'GET /api/v1/auth/oidc/callback': open,
  'GET /api/v1/auth/oidc/sign-out': open,
  // The local exchange: refused on a network installation, which signs in through OIDC.
  'POST /api/v1/session': open,
  // Everyone reads and ends their own sessions, and reads their own sign-ins.
  'GET /api/v1/session': signedIn,
  'DELETE /api/v1/session': signedIn,
  'GET /api/v1/sessions': signedIn,
  'DELETE /api/v1/sessions': signedIn,
  'DELETE /api/v1/sessions/:id': signedIn,
  'GET /api/v1/audit': signedIn,
  // The installation and who reaches it: the Owner and Admins.
  'GET /api/v1/installation': admin,
  'GET /api/v1/installation/screenshots': admin,
  'PUT /api/v1/installation/screenshots': admin,
  'GET /api/v1/members': admin,
  'PATCH /api/v1/members/:id': admin,
  'DELETE /api/v1/members/:id': admin,
  // Organisations: everyone lists the ones they see; the installation's Owner and Admins make and
  // delete them; each one's Admins name it and manage its members.
  'GET /api/v1/organisations': declare('signed-in', 'none', 'read'),
  'POST /api/v1/organisations': admin,
  [`PATCH ${organisation}`]: lead,
  [`DELETE ${organisation}`]: admin,
  [`GET ${organisation}/members`]: lead,
  [`POST ${organisation}/members/lookup`]: lead,
  [`POST ${organisation}/members`]: lead,
  [`PUT ${organisation}/members/:id`]: lead,
  [`DELETE ${organisation}/members/:id`]: lead,
  // Moving needs Admin of both organisations, which the handler checks.
  [`GET ${project}/move`]: manage,
  [`POST ${project}/move`]: manage,
  // Everyone manages their own tokens; the handler keeps everyone's to the Owner and Admins.
  'GET /api/v1/tokens': signedIn,
  'POST /api/v1/tokens': signedIn,
  'DELETE /api/v1/tokens/:id': signedIn,
  'GET /api/v1/service-accounts': admin,
  'POST /api/v1/service-accounts': admin,
  'GET /api/v1/service-accounts/seen': admin,
  'PATCH /api/v1/service-accounts/:id': admin,
  'DELETE /api/v1/service-accounts/:id': admin,
  [`GET ${project}/members`]: manage,
  [`PUT ${project}/members/:id`]: manage,
  [`DELETE ${project}/members/:id`]: manage,
  [`DELETE ${project}`]: manage,
  // A project's settings: anyone with a role on it reads them, its Admin changes them.
  [`GET ${project}/settings`]: declare('read', 'project'),
  [`PATCH ${project}/settings`]: manage,
  // Lists and images across projects: each shows only what the caller sees.
  'GET /api/v1/projects': declare('read', 'route', 'read'),
  'GET /api/v1/blobs/:sha256': declare('read', 'route', 'read'),
  'GET /api/v1/activity': upload,
  'DELETE /api/v1/activity/uploads/:upload': declare('write', 'route'),
  // Reading a project.
  [`GET ${project}/sides`]: read,
  [`GET ${project}/revisions`]: read,
  [`GET ${project}/revisions/:revision`]: read,
  [`GET ${project}/revisions/:revision/preview`]: read,
  [`GET ${project}/revisions/:revision/thumbnail`]: read,
  [`GET ${project}/compare`]: read,
  [`GET ${project}/compare/regions`]: read,
  [`GET ${project}/revisions/:revision/review.json`]: read,
  [`GET ${design}`]: read,
  [`GET ${design}/versions/:version/preview`]: declare('read', 'project'),
  [`GET ${design}/versions/:version/files`]: read,
  [`GET ${design}/outline`]: read,
  [`GET ${design}/elements`]: read,
  [`GET ${design}/search`]: read,
  [`GET ${design}/versions/:version/changes`]: read,
  [`GET ${design}/versions/:version/ways`]: read,
  // Put together by the renderer from kept results: it draws nothing.
  [`GET ${design}/versions/:version/checks`]: read,
  [`GET ${design}/versions/:version/differs`]: read,
  [`GET ${design}/versions/:version/handoff`]: read,
  [`GET ${design}/versions/:version/handoff/files`]: read,
  [`GET ${design}/versions/:version/handoff.zip`]: read,
  [`GET ${design}/review`]: read,
  // The files an app takes: the POST only carries the checksums it holds.
  [`POST ${design}/app-files`]: read,
  // That something changed, to an open page: a browser's session only.
  [`GET ${project}/events`]: declare('read', 'project'),
  [`GET ${design}/directions`]: read,
  [`GET ${design}/directions/:direction`]: read,
  // What browsers found on the design; the POST only carries the names asked for.
  [`POST ${design}/results/find`]: read,
  // Kept by whoever may approve: a comparison among them carries an approval to a later version.
  [`POST ${design}/versions/:version/analysis`]: declare('read', 'project'),
  // Comment export writes nothing: its POST only renders the report.
  [`GET ${project}/comment-export`]: read,
  [`POST ${project}/comment-export`]: read,
  // Judging: comment, reply, resolve, reopen, decide.
  [`PUT ${project}/revisions/:revision/review.json`]: judge,
  [`POST ${design}/comments`]: judge,
  // The handler admits the comment's author only, while it is not fixed or resolved.
  [`PATCH ${design}/comments/:id`]: judge,
  [`DELETE ${design}/comments/:id`]: judge,
  [`POST ${design}/comments/:id/resolve`]: judge,
  [`POST ${design}/comments/:id/reopen`]: judge,
  [`POST ${design}/comments/:id/reply`]: judge,
  // The handler admits the reply's writer only, while the comment is not resolved.
  [`PATCH ${design}/comments/:id/reply`]: judge,
  [`PUT ${design}/decisions/:screen`]: judge,
  [`DELETE ${design}/decisions/:screen`]: judge,
  [`PUT ${design}/approvals`]: judge,
  [`DELETE ${design}/approvals`]: judge,
  // Sorting a content value that breaks a screen, and undoing it.
  [`POST ${design}/sorted`]: judge,
  [`DELETE ${design}/sorted/:id`]: judge,
  [`POST ${design}/comments/:id/fix`]: fix,
  // Creating a design in a project that has none; a new project needs the Owner or an Admin.
  [`POST ${design}`]: declare('write', 'route', 'edit_designs'),
  // Editing a design.
  [`POST ${design}/operations`]: edit,
  [`POST ${design}/versions`]: edit,
  [`PUT ${design}/locks/:screen`]: edit,
  [`DELETE ${design}/locks/:screen`]: edit,
  // Directions: started and closed like an edit. Choosing one changes the design and removing one is
  // for good, so both are the project Admin's in a browser: no token, as for other removals.
  [`POST ${design}/directions`]: edit,
  [`POST ${design}/directions/:direction/close`]: edit,
  [`POST ${design}/directions/:direction/use`]: manage,
  [`POST ${design}/directions/picks`]: manage,
  [`DELETE ${design}/directions/:direction`]: manage,
  // Uploads and imports into a project; a new project needs the Owner or an Admin.
  'POST /api/v1/uploads': upload,
  [`GET ${uploads}`]: upload,
  [`PUT ${uploads}/blobs/:sha256`]: upload,
  [`POST ${uploads}/batch`]: upload,
  [`POST ${uploads}/seal`]: upload,
  'POST /api/v1/imports/:format': upload,
  'POST /api/v1/imports/staged/:id': upload,
};

const keyOf = (method: string, url: string) => `${method === 'HEAD' ? 'GET' : method} ${url}`;

/** What a route needs; undefined for a route nobody declared (refused). */
export const declarationOf = (method: string, url: string | undefined): Declaration | undefined =>
  url === undefined ? undefined : routeAccess[keyOf(method, url)];

export interface AccessRefusal {
  status: number;
  error: string;
  message: string;
}

export const forbiddenRole: AccessRefusal = {
  status: 403,
  error: 'forbidden_role',
  message: 'Your role cannot do that here.',
};

/** A project the caller has no role on reads exactly as one that does not exist. */
export const noProject: AccessRefusal = { status: 404, error: 'project_not_found', message: 'No such project.' };

/** An organisation the caller has no role in reads exactly as one that does not exist. */
export const noOrganisation: AccessRefusal = {
  status: 404,
  error: 'organisation_not_found',
  message: 'No such organisation.',
};

/** Why the caller's role does not reach this need on the project; undefined when it does. */
export function projectRefusal(standing: Standing, project: string, need: Need): AccessRefusal | undefined {
  const role = roleOn(standing, project);
  if (!role) return noProject;
  return allows(role, need) ? undefined : forbiddenRole;
}

/** Why the caller may not manage the organisation. */
function organisationRefusal(standing: Standing, organisation: string): AccessRefusal | undefined {
  if (!sees(standing, organisation)) return noOrganisation;
  return administers(standing, organisation) ? undefined : forbiddenRole;
}

/** What the path names. */
export interface Named {
  project?: string;
  organisation?: string;
}

/** Why a session may not use the route; `route` scopes are checked by the route itself. */
export function refusalOf(
  declaration: Declaration | undefined,
  standing: Standing,
  { project, organisation }: Named,
): AccessRefusal | undefined {
  if (!declaration) return forbiddenRole;
  const { permission, scope } = declaration;
  if (permission === 'public' || permission === 'signed-in' || scope === 'route') return undefined;
  if (scope === 'installation') return runsInstallation(standing) ? undefined : forbiddenRole;
  if (scope === 'project') return projectRefusal(standing, project ?? '', permission);
  return organisationRefusal(standing, organisation ?? '');
}

/** Refuses, at registration, any route without a declaration. Add it before any route. */
export function requireDeclaredAccess(app: FastifyInstance): void {
  app.addHook('onRoute', (route) => {
    const methods = Array.isArray(route.method) ? route.method : [route.method];
    for (const method of methods)
      if (!declarationOf(method, route.url))
        throw new Error(`route ${method} ${route.url} declares no access (route-access.ts)`);
  });
}
