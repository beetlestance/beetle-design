/* The agent editing API for a design (D2 step 3). Like review.json (decision 016) one URL takes
   either credential: the push token (an agent, `token:push`) or a browser session (owner writes
   with CSRF; Viewers read). Refusals name each problem so an agent can correct its operations. */
import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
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
import type { Outcome } from '../../domain/upload.js';
import type { PushTokens } from '../../ports/push-tokens.js';
import { projectPathPattern } from './params.js';
import { pushTokenGuard } from './push-token-guard.js';

type Guard = (request: FastifyRequest, reply: FastifyReply) => Promise<unknown>;
interface Session {
  guard: Guard;
  actorOf: (request: FastifyRequest) => string;
}
type Query = Record<string, string | undefined>;

const design = '/api/v1/projects/:project/design';
const versionPattern = /^([0-9a-f]{32}|head)$/;
const screenPattern = /^[a-z0-9][a-z0-9-]{0,39}$/;
const error = (code: string, message: string) => ({ error: code, message });
const fromAgent = (request: FastifyRequest) => request.headers.authorization !== undefined;

async function answer<T>(reply: FastifyReply, outcome: Outcome<T>, status = 200) {
  if (!outcome.ok) {
    const { status: code, error: name, message, problems } = outcome.failure;
    return reply.code(code).send({ ...error(name, message.slice(0, 1000)), ...(problems ? { problems } : {}) });
  }
  return reply.code(status).send(outcome.value);
}

const bad = (reply: FastifyReply, message: string) => reply.code(400).send(error('invalid_request', message));

const project = (request: FastifyRequest) => (request.params as { project: string }).project;
const versionOf = (request: FastifyRequest) => ((request.query ?? {}) as Query).version ?? 'head';
const invalid = (reply: FastifyReply, errors: string[]) => bad(reply, errors.slice(0, 5).join('; ').slice(0, 1000));
type HolderOf = (request: FastifyRequest, agent: string | undefined) => Holder;

function readRoutes(scope: FastifyInstance, deps: EditDeps): void {
  scope.get(`${design}/outline`, async (request, reply) =>
    answer(reply, await readOutline(deps, project(request), versionOf(request))),
  );

  scope.get(`${design}/elements`, async (request, reply) => {
    const { file, id } = request.query as Query;
    if (!file || !designPathPattern.test(file) || !id || !idPattern.test(id))
      return bad(reply, 'Need file (a markup path) and id (an element id).');
    return answer(reply, await readElement(deps, project(request), versionOf(request), file, id));
  });

  scope.get(`${design}/search`, async (request, reply) => {
    const { q } = request.query as Query;
    if (!q || q.length > 200) return bad(reply, 'Need q, up to 200 characters.');
    return answer(reply, await searchDesign(deps, project(request), versionOf(request), q));
  });

  scope.get<{ Params: { project: string; version: string } }>(
    `${design}/versions/:version/changes`,
    async (request, reply) => {
      const { against } = request.query as Query;
      if (!versionPattern.test(request.params.version) || (against !== undefined && !versionPattern.test(against)))
        return bad(reply, 'Need version ids or head.');
      return answer(reply, await readChanges(deps, project(request), request.params.version, against));
    },
  );
}

function writeRoutes(scope: FastifyInstance, deps: EditDeps, holder: HolderOf): void {
  scope.post(`${design}/operations`, { bodyLimit: 2 * 1024 * 1024 }, async (request, reply) => {
    const body = checkDesignOperationsRequest(request.body);
    if (!body.ok) return invalid(reply, body.errors);
    const { base, operations, message, agent } = body.value;
    const outcome = await editDesign(deps, {
      project: project(request),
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
    return answer(reply, await nameVersion(deps, project(request), body.value.base, body.value.message), 201);
  });

  scope.put<{ Params: { project: string; screen: string } }>(`${design}/locks/:screen`, async (request, reply) => {
    if (!screenPattern.test(request.params.screen)) return bad(reply, 'Need a screen id.');
    const body = checkDesignLockRequest(request.body ?? {});
    if (!body.ok) return invalid(reply, body.errors);
    return answer(
      reply,
      await lockScreen(deps, project(request), request.params.screen, holder(request, body.value.agent)),
    );
  });

  scope.delete<{ Params: { project: string; screen: string } }>(`${design}/locks/:screen`, async (request, reply) => {
    if (!screenPattern.test(request.params.screen)) return bad(reply, 'Need a screen id.');
    const { agent } = request.query as Query;
    deps.locks.release(project(request), request.params.screen, holder(request, agent), deps.runtime.now());
    return reply.code(204).send();
  });
}

export function designEditRoutes(app: FastifyInstance, deps: EditDeps, tokens: PushTokens, session: Session): void {
  const token = pushTokenGuard(tokens);
  const holder: HolderOf = (request, agent) =>
    fromAgent(request)
      ? { by: pushTokenAgent.name, agent: agent ?? 'Agent' }
      : { by: session.actorOf(request), agent: agent ?? 'Owner' };
  app.register(async (scope) => {
    scope.addHook('onRequest', async (request, reply) =>
      fromAgent(request) ? token(request, reply) : session.guard(request, reply),
    );
    scope.addHook('preValidation', async (request, reply) => {
      if (!projectPathPattern.test(project(request))) return bad(reply, 'Need a project id.');
      const query = (request.query ?? {}) as Record<string, unknown>;
      // A parameter given twice arrives as a list: refused, so every one below is a string.
      if (Object.values(query).some((v) => typeof v !== 'string')) return bad(reply, 'Give each parameter once.');
      const { version } = query as Query;
      if (version !== undefined && !versionPattern.test(version)) return bad(reply, 'Need a version id or head.');
      return undefined;
    });
    readRoutes(scope, deps);
    writeRoutes(scope, deps, holder);
  });
}
