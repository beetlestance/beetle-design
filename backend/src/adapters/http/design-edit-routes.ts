/* The agent editing API for a design (D2 step 3). Like review.json (decision 016) one URL takes
   either credential: the push token (an agent, `token:push`) or a browser session (owner writes
   with CSRF; Viewers read). Refusals name each problem so an agent can correct its operations. */
import type { FastifyInstance, FastifyRequest } from 'fastify';
import { checkDesignLockRequest, checkDesignNameRequest, checkDesignOperationsRequest } from '@beetle-design/contracts';
import {
  editDesign,
  lockScreen,
  nameVersion,
  readChanges,
  readElement,
  readOutline,
  searchDesign,
  type EditDeps,
} from '../../application/design-edit.js';
import type { Holder } from '../../application/design-locks.js';
import { idPattern } from '../../domain/design-html.js';
import { designPathPattern } from '../../domain/design.js';
import { pushTokenAgent } from '../../domain/review.js';
import type { PushTokens } from '../../ports/push-tokens.js';
import {
  answer,
  bad,
  design,
  designScope,
  fromAgent,
  invalid,
  projectOf,
  screenPattern,
  versionPattern,
  type DesignSession,
} from './design-http.js';

type Query = Record<string, string | undefined>;

/** A person's name as a lock shows it: at most 40 characters. */
const lockName = (name: string) => [...name].slice(0, 40).join('').trim();

const versionOf = (request: FastifyRequest) => ((request.query ?? {}) as Query).version ?? 'head';
type HolderOf = (request: FastifyRequest, agent: string | undefined) => Holder;

function readRoutes(scope: FastifyInstance, deps: EditDeps): void {
  scope.get(`${design}/outline`, async (request, reply) =>
    answer(reply, await readOutline(deps, projectOf(request), versionOf(request))),
  );

  scope.get(`${design}/elements`, async (request, reply) => {
    const { file, id } = request.query as Query;
    if (!file || !designPathPattern.test(file) || !id || !idPattern.test(id))
      return bad(reply, 'Need file (a markup path) and id (an element id).');
    return answer(reply, await readElement(deps, projectOf(request), versionOf(request), file, id));
  });

  scope.get(`${design}/search`, async (request, reply) => {
    const { q } = request.query as Query;
    if (!q || q.length > 200) return bad(reply, 'Need q, up to 200 characters.');
    return answer(reply, await searchDesign(deps, projectOf(request), versionOf(request), q));
  });

  scope.get<{ Params: { project: string; version: string } }>(
    `${design}/versions/:version/changes`,
    async (request, reply) => {
      const { against } = request.query as Query;
      if (!versionPattern.test(request.params.version) || (against !== undefined && !versionPattern.test(against)))
        return bad(reply, 'Need version ids or head.');
      return answer(reply, await readChanges(deps, projectOf(request), request.params.version, against));
    },
  );
}

function writeRoutes(scope: FastifyInstance, deps: EditDeps, holder: HolderOf): void {
  scope.post(`${design}/operations`, { bodyLimit: 2 * 1024 * 1024 }, async (request, reply) => {
    const body = checkDesignOperationsRequest(request.body);
    if (!body.ok) return invalid(reply, body.errors);
    const { base, operations, message, agent } = body.value;
    const outcome = await editDesign(deps, {
      project: projectOf(request),
      base,
      operations,
      message,
      holder: holder(request, agent),
    });
    return answer(reply, outcome, 201);
  });

  scope.post(`${design}/versions`, async (request, reply) => {
    const body = checkDesignNameRequest(request.body);
    if (!body.ok) return invalid(reply, body.errors);
    return answer(reply, await nameVersion(deps, projectOf(request), body.value.base, body.value.message), 201);
  });

  scope.put<{ Params: { project: string; screen: string } }>(`${design}/locks/:screen`, async (request, reply) => {
    if (!screenPattern.test(request.params.screen)) return bad(reply, 'Need a screen id.');
    const body = checkDesignLockRequest(request.body ?? {});
    if (!body.ok) return invalid(reply, body.errors);
    return answer(
      reply,
      await lockScreen(deps, projectOf(request), request.params.screen, holder(request, body.value.agent)),
    );
  });

  scope.delete<{ Params: { project: string; screen: string } }>(`${design}/locks/:screen`, async (request, reply) => {
    if (!screenPattern.test(request.params.screen)) return bad(reply, 'Need a screen id.');
    const { agent } = request.query as Query;
    deps.locks.release(projectOf(request), request.params.screen, holder(request, agent), deps.runtime.now());
    return reply.code(204).send();
  });
}

export function designEditRoutes(
  app: FastifyInstance,
  deps: EditDeps,
  tokens: PushTokens,
  session: DesignSession,
): void {
  const holder: HolderOf = (request, agent) =>
    fromAgent(request)
      ? { by: pushTokenAgent.name, agent: agent ?? 'Agent' }
      : { by: session.actorOf(request), agent: agent ?? lockName(session.callerOf(request).name) };
  designScope(app, tokens, session, (scope) => {
    readRoutes(scope, deps);
    writeRoutes(scope, deps, holder);
  });
}
