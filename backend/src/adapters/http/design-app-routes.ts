/* What the builder of an app takes from a design: the handoff, and the files `beetle-design sync`
   writes. That POST only carries the checksums the app holds and changes nothing: any role on the
   project, or a token with read. */
import type { FastifyInstance } from 'fastify';
import { checkDesignAppFilesRequest } from '@beetle-design/contracts';
import { readAppFiles } from '../../application/app-files.js';
import type { HandoffDeps } from '../../application/handoff.js';
import { handoffRoutes } from './handoff-routes.js';
import { answer, design, designScope, invalid, projectOf, type DesignSession } from './design-http.js';

export function builderRoutes(app: FastifyInstance, deps: HandoffDeps, session: DesignSession): void {
  handoffRoutes(app, deps, session);
  designScope(app, session, (scope) => {
    scope.post(`${design}/app-files`, async (request, reply) => {
      const body = checkDesignAppFilesRequest(request.body);
      if (!body.ok) return invalid(reply, body.errors);
      return answer(reply, await readAppFiles(deps, projectOf(request), body.value));
    });
  });
}
