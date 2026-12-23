/* Which roles each API route admits (decision 022). Every route the server registers must be
   declared here: registering one that is not fails at startup, so a new route cannot be reachable
   by a Viewer by accident. `public` routes need no session (health and sign-in). The push token
   is a separate credential with its own scope (uploads, imports, review.json and
   designs' editing and comments) and is never a
   Viewer; these roles apply to browser sessions. */
import type { FastifyInstance } from 'fastify';
import type { Role } from '../../domain/people.js';

export type Access = 'public' | readonly Role[];

const owner: readonly Role[] = ['owner'];
const anyone: readonly Role[] = ['owner', 'viewer'];
const project = '/api/v1/projects/:project';
const upload = '/api/v1/uploads/:upload';

/** `METHOD path`, with the path as Fastify registers it. A HEAD route is its GET's. */
export const routeAccess: Readonly<Record<string, Access>> = {
  'GET /api/v1/health': 'public',
  'GET /api/v1/auth/oidc': 'public',
  'GET /api/v1/auth/oidc/start': 'public',
  'GET /api/v1/auth/oidc/callback': 'public',
  // The local exchange: refused on a network installation, which signs in through OIDC.
  'POST /api/v1/session': 'public',
  // Everyone reads and ends their own session.
  'GET /api/v1/session': anyone,
  'DELETE /api/v1/session': anyone,
  // Installation and access: the owner's.
  'GET /api/v1/installation': owner,
  'GET /api/v1/sessions': owner,
  'DELETE /api/v1/sessions': owner,
  'DELETE /api/v1/sessions/:id': owner,
  'GET /api/v1/viewers': owner,
  'POST /api/v1/viewers': owner,
  'DELETE /api/v1/viewers/:id': owner,
  'GET /api/v1/push-token': owner,
  'PUT /api/v1/push-token': owner,
  // Reading: everyone.
  'GET /api/v1/projects': anyone,
  [`GET ${project}/revisions`]: anyone,
  [`GET ${project}/revisions/:revision`]: anyone,
  [`GET ${project}/compare`]: anyone,
  [`GET ${project}/compare/regions`]: anyone,
  'GET /api/v1/blobs/:sha256': anyone,
  [`GET ${project}/revisions/:revision/review.json`]: anyone,
  [`GET ${project}/design`]: anyone,
  [`GET ${project}/design/versions/:version/files`]: anyone,
  [`GET ${project}/design/outline`]: anyone,
  [`GET ${project}/design/elements`]: anyone,
  [`GET ${project}/design/search`]: anyone,
  [`GET ${project}/design/versions/:version/changes`]: anyone,
  [`GET ${project}/design/review`]: anyone,
  // Comment export writes nothing: its POST only renders the report.
  [`GET ${project}/comment-export`]: anyone,
  [`POST ${project}/comment-export`]: anyone,
  // Writing, and the owner's upload activity: the owner's.
  [`DELETE ${project}`]: owner,
  [`PUT ${project}/revisions/:revision/review.json`]: owner,
  [`POST ${project}/design/operations`]: owner,
  [`POST ${project}/design/versions`]: owner,
  [`PUT ${project}/design/locks/:screen`]: owner,
  [`DELETE ${project}/design/locks/:screen`]: owner,
  [`POST ${project}/design/comments`]: owner,
  [`POST ${project}/design/comments/:id/fix`]: owner,
  [`POST ${project}/design/comments/:id/resolve`]: owner,
  [`POST ${project}/design/comments/:id/reopen`]: owner,
  [`PUT ${project}/design/decisions/:screen`]: owner,
  [`DELETE ${project}/design/decisions/:screen`]: owner,
  'GET /api/v1/activity': owner,
  'DELETE /api/v1/activity/uploads/:upload': owner,
  'POST /api/v1/uploads': owner,
  [`GET ${upload}`]: owner,
  [`PUT ${upload}/blobs/:sha256`]: owner,
  [`POST ${upload}/batch`]: owner,
  [`POST ${upload}/seal`]: owner,
  'POST /api/v1/imports/:format': owner,
  'POST /api/v1/imports/staged/:id': owner,
};

const keyOf = (method: string, url: string) => `${method === 'HEAD' ? 'GET' : method} ${url}`;

/** What a route admits; undefined for a route nobody declared (refused). */
export const accessOf = (method: string, url: string | undefined): Access | undefined =>
  url === undefined ? undefined : routeAccess[keyOf(method, url)];

/** Whether a session with this role may use the route. An undeclared route admits nobody. */
export function admitsRole(method: string, url: string | undefined, role: Role): boolean {
  const access = accessOf(method, url);
  return access !== undefined && (access === 'public' || access.includes(role));
}

/** Refuses, at registration, any route without a declaration. Add it before any route. */
export function requireDeclaredAccess(app: FastifyInstance): void {
  app.addHook('onRoute', (route) => {
    const methods = Array.isArray(route.method) ? route.method : [route.method];
    for (const method of methods)
      if (accessOf(method, route.url) === undefined)
        throw new Error(`route ${method} ${route.url} declares no roles (route-access.ts)`);
  });
}
