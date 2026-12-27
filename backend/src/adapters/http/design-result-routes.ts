/* What browsers found on a design: read by everyone who sees the project, written by a signed-in
   Reviewer and above (route-access.ts). A token only reads. */
import type { FastifyInstance } from 'fastify';
import { checkDesignResults, checkDesignResultsFindRequest } from '@beetle-design/contracts';
import { findDesignResults, keepDesignResults, type ResultDeps } from '../../application/design-results.js';
import { bad, answer, design, designScope, invalid, projectOf, type DesignSession } from './design-http.js';

/** Thousands of names, or a batch of full results. */
const bodyLimit = 4 * 1024 * 1024;

export function designResultRoutes(app: FastifyInstance, deps: ResultDeps, session: DesignSession): void {
  designScope(app, session, (scope) => {
    scope.post(`${design}/results/find`, { bodyLimit }, async (request, reply) => {
      const body = checkDesignResultsFindRequest(request.body);
      if (!body.ok) return invalid(reply, body.errors);
      return answer(reply, await findDesignResults(deps, projectOf(request), body.value.names));
    });
    scope.post(`${design}/results`, { bodyLimit }, async (request, reply) => {
      const body = checkDesignResults(request.body);
      if (!body.ok) return invalid(reply, body.errors);
      if (body.value.results.some((r) => r.name.startsWith('s|')))
        return bad(reply, 'Only the renderer can write comparisons.');
      return answer(reply, await keepDesignResults(deps, projectOf(request), body.value), 204);
    });
  });
}
