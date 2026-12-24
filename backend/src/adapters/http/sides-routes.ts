/* Which sides a project has (D3). */
import type { FastifyInstance } from 'fastify';
import { readSides, type SidesDeps } from '../../application/sides.js';
import { answer, designScope, projectOf, type DesignSession } from './design-http.js';

export function sidesRoutes(app: FastifyInstance, deps: SidesDeps, session: DesignSession): void {
  designScope(app, session, (scope) => {
    scope.get('/api/v1/projects/:project/sides', async (request, reply) =>
      answer(reply, await readSides(deps, projectOf(request))),
    );
  });
}
