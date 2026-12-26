/* A design's directions (D5): list, read, start, close, use (whole, or by picks) and remove. Using and removing
   are the project Admin's, in a browser session (route-access.ts); the rest also take a token. */
import type { FastifyInstance, FastifyRequest } from 'fastify';
import {
  checkDesignDirectionRequest,
  checkDesignDirectionUseRequest,
  checkDesignPicksRequest,
} from '@beetle-design/contracts';
import { auditOf } from '../../application/access-deps.js';
import { useDirectionPicks } from '../../application/direction-picks.js';
import {
  closeDirection,
  listDirections,
  readDirection,
  removeDirection,
  startDirection,
  useDirection,
  type DirectionDeps,
} from '../../application/directions.js';
import {
  answer,
  bad,
  design,
  designScope,
  invalid,
  projectOf,
  versionPattern,
  type DesignSession,
} from './design-http.js';
import { directionPattern } from './params.js';

interface One {
  Params: { project: string; direction: string };
}

const directions = `${design}/directions`;

const idOf = (request: FastifyRequest<One>) =>
  directionPattern.test(request.params.direction) ? request.params.direction : undefined;

const needId = 'Need a direction id.';

function readRoutes(scope: FastifyInstance, deps: DirectionDeps): void {
  scope.get(directions, async (request, reply) => answer(reply, await listDirections(deps, projectOf(request))));

  scope.get<One>(`${directions}/:direction`, async (request, reply) => {
    const id = idOf(request);
    return id ? answer(reply, await readDirection(deps, projectOf(request), id)) : bad(reply, needId);
  });
}

function editRoutes(scope: FastifyInstance, deps: DirectionDeps, session: DesignSession): void {
  scope.post(directions, async (request, reply) => {
    const body = checkDesignDirectionRequest(request.body);
    if (!body.ok) return invalid(reply, body.errors);
    const by = session.callerOf(request).actor;
    return answer(reply, await startDirection(deps, projectOf(request), { ...body.value, by }), 201);
  });

  scope.post<One>(`${directions}/:direction/close`, async (request, reply) => {
    const id = idOf(request);
    if (!id) return bad(reply, needId);
    return answer(reply, await closeDirection(deps, projectOf(request), id, session.callerOf(request).actor));
  });
}

function adminRoutes(scope: FastifyInstance, deps: DirectionDeps, session: DesignSession): void {
  scope.post<One>(`${directions}/:direction/use`, async (request, reply) => {
    const id = idOf(request);
    if (!id) return bad(reply, needId);
    const body = checkDesignDirectionUseRequest(request.body);
    if (!body.ok) return invalid(reply, body.errors);
    const { actor: by } = session.callerOf(request);
    const { head } = body.value;
    if (!versionPattern.test(head)) return bad(reply, 'Need the direction’s head.');
    return answer(reply, await useDirection(deps, { project: projectOf(request), id, head, by }), 201);
  });

  scope.post(`${directions}/picks`, async (request, reply) => {
    const body = checkDesignPicksRequest(request.body);
    if (!body.ok) return invalid(reply, body.errors);
    const { actor: by } = session.callerOf(request);
    const made = await useDirectionPicks(deps, projectOf(request), { request: body.value, by });
    return answer(reply, made, body.value.dryRun ? 200 : 201);
  });

  scope.delete<One>(`${directions}/:direction`, async (request, reply) => {
    const id = idOf(request);
    if (!id) return bad(reply, needId);
    const project = projectOf(request);
    const { actor, standing, address } = session.callerOf(request);
    const removed = await removeDirection(deps, project, id, ({ name }) =>
      auditOf(
        deps.runtime,
        { actor, standing, address },
        { action: 'direction_removed', target: name, project, detail: name },
      ),
    );
    return answer(reply, removed, 204);
  });
}

export function designDirectionRoutes(app: FastifyInstance, deps: DirectionDeps, session: DesignSession): void {
  designScope(app, session, (scope) => {
    readRoutes(scope, deps);
    editRoutes(scope, deps, session);
    adminRoutes(scope, deps, session);
  });
}
