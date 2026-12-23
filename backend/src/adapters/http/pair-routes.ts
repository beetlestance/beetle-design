/* A project's sides, and the pairs its Admins correct (D3). */
import type { FastifyInstance } from 'fastify';
import { checkPairRequest } from '@beetle-design/contracts';
import { clearPair, readSides, setPair, type PairDeps } from '../../application/pairs.js';
import type { Pair } from '../../ports/pair-store.js';
import { answer, bad, designScope, invalid, projectOf, type DesignSession } from './design-http.js';
import { writerOf } from './writer.js';

const project = '/api/v1/projects/:project';
const idPattern = /^[A-Za-z0-9][A-Za-z0-9._:-]{0,199}$/;
interface Named {
  Params: { project: string; kind: string; implementation: string };
}

function namedBy({ kind, implementation }: Named['Params']): Pick<Pair, 'kind' | 'implementation'> | undefined {
  if (kind !== 'case' && kind !== 'skin' && kind !== 'viewport') return undefined;
  return idPattern.test(implementation) ? { kind, implementation } : undefined;
}

export function pairRoutes(app: FastifyInstance, deps: PairDeps, session: DesignSession): void {
  designScope(app, session, (scope) => {
    scope.get(`${project}/sides`, async (request, reply) => answer(reply, await readSides(deps, projectOf(request))));

    scope.put<Named>(`${project}/pairs/:kind/:implementation`, async (request, reply) => {
      const named = namedBy(request.params);
      if (!named) return bad(reply, 'Need case, skin or viewport, and its id.');
      const body = checkPairRequest(request.body);
      if (!body.ok) return invalid(reply, body.errors);
      const actor = writerOf(session.callerOf(request), projectOf(request));
      return answer(reply, await setPair(deps, projectOf(request), { ...named, ...body.value }, actor));
    });

    scope.delete<Named>(`${project}/pairs/:kind/:implementation`, async (request, reply) => {
      const named = namedBy(request.params);
      if (!named) return bad(reply, 'Need case, skin or viewport, and its id.');
      return answer(reply, await clearPair(deps, projectOf(request), named.kind, named.implementation));
    });
  });
}
