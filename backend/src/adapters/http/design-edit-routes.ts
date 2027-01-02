import { addressPattern } from '@beetle-design/contracts/address';
/* The agent editing API for a design (D2 step 3). Like review.json (decision 016) one URL takes
   either credential: a personal access token or a browser session (writes with CSRF), each within
   its person's role. A screen lock belongs to one credential. Refusals name each problem so an
   agent can correct its operations. */
import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import {
  checkDesignCreateRequest,
  checkDesignLockRequest,
  checkDesignNameRequest,
  checkDesignOperationsRequest,
} from '@beetle-design/contracts';
import {
  addDesign,
  editDesign,
  lockScreen,
  nameVersion,
  readChanges,
  readElement,
  readOutline,
  readWays,
  searchDesign,
  type EditDeps,
} from '../../application/design-edit.js';
import { lockKey, type Holder } from '../../application/design-locks.js';
import { designPathPattern } from '../../domain/design.js';
import {
  answer,
  bad,
  design,
  designScope,
  invalid,
  placeOf,
  projectOf,
  screenPattern,
  versionPattern,
} from './design-http.js';
import { projectIdPattern } from './params.js';
import { allowUpload, organisationFor, type UploadSession } from './upload-access.js';

type Query = Record<string, string | undefined>;

/** A person's name as a lock shows it: at most 40 characters. */
const lockName = (name: string) => [...name].slice(0, 40).join('').trim();

const versionOf = (request: FastifyRequest) => ((request.query ?? {}) as Query).version ?? 'head';
type HolderOf = (request: FastifyRequest, agent: string | undefined) => Holder;

function readRoutes(scope: FastifyInstance, deps: EditDeps): void {
  scope.get(`${design}/outline`, async (request, reply) => {
    const { screen } = request.query as Query;
    if (screen !== undefined && !screenPattern.test(screen)) return bad(reply, 'Need screen as a screen id.');
    return answer(reply, await readOutline(deps, placeOf(request), versionOf(request), screen));
  });

  scope.get(`${design}/elements`, async (request, reply) => {
    const { file, id } = request.query as Query;
    if (!file || !designPathPattern.test(file) || !id || !addressPattern.test(id))
      return bad(reply, 'Need file (a markup path) and id (an element id or address).');
    return answer(reply, await readElement(deps, placeOf(request), versionOf(request), { file, id }));
  });

  scope.get(`${design}/search`, async (request, reply) => {
    const { q } = request.query as Query;
    if (!q || q.length > 200) return bad(reply, 'Need q, up to 200 characters.');
    return answer(reply, await searchDesign(deps, placeOf(request), versionOf(request), q));
  });

  scope.get<{ Params: { project: string; version: string } }>(
    `${design}/versions/:version/ways`,
    async (request, reply) => {
      if (!versionPattern.test(request.params.version)) return bad(reply, 'Need a version id or head.');
      return answer(reply, await readWays(deps, placeOf(request), request.params.version));
    },
  );

  scope.get<{ Params: { project: string; version: string } }>(
    `${design}/versions/:version/changes`,
    async (request, reply) => {
      const { against } = request.query as Query;
      if (!versionPattern.test(request.params.version) || (against !== undefined && !versionPattern.test(against)))
        return bad(reply, 'Need version ids or head.');
      return answer(reply, await readChanges(deps, placeOf(request), request.params.version, against));
    },
  );
}

function writeRoutes(scope: FastifyInstance, deps: EditDeps, holder: HolderOf): void {
  scope.post(`${design}/operations`, { bodyLimit: createBytes }, async (request, reply) => {
    const body = checkDesignOperationsRequest(request.body);
    if (!body.ok) return invalid(reply, body.errors);
    const { base, operations, message, agent } = body.value;
    const outcome = await editDesign(deps, {
      ...placeOf(request),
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
      await lockScreen(deps, placeOf(request), request.params.screen, holder(request, body.value.agent)),
    );
  });

  scope.delete<{ Params: { project: string; screen: string } }>(`${design}/locks/:screen`, async (request, reply) => {
    if (!screenPattern.test(request.params.screen)) return bad(reply, 'Need a screen id.');
    const { agent } = request.query as Query;
    const { project, direction } = placeOf(request);
    deps.locks.release(lockKey(project, direction), request.params.screen, holder(request, agent), deps.runtime.now());
    return reply.code(204).send();
  });
}

/** Files of 16 MiB as JSON strings: their quotes and line ends are escaped. */
const createBytes = 24 * 1024 * 1024;

/** Creating a design, allowed as an upload into the project is, and checked before the body is read. */
function createRoute(scope: FastifyInstance, deps: EditDeps, session: UploadSession): void {
  const onRequest = async (request: FastifyRequest, reply: FastifyReply) => {
    const project = projectOf(request);
    if (!projectIdPattern.test(project)) return bad(reply, 'Need a project id, which starts with a letter or digit.');
    return allowUpload(session, request, reply, { project, close: true });
  };
  scope.post(design, { bodyLimit: createBytes, onRequest }, async (request, reply) => {
    const body = checkDesignCreateRequest(request.body);
    if (!body.ok) return invalid(reply, body.errors);
    const { files, message = null, organisation: named = null } = body.value;
    // Checked again with the organisation the body names, which was not read yet.
    await allowUpload(session, request, reply, { project: projectOf(request), organisation: named });
    // Awaiting a sent reply yields nothing, so whether it refused is read from the reply.
    if (reply.sent) return reply;
    const by = session.callerOf(request).actor;
    const design = { files, message, by, organisation: organisationFor(request) };
    return answer(reply, await addDesign(deps, projectOf(request), design), 201);
  });
}

export function designEditRoutes(app: FastifyInstance, deps: EditDeps, session: UploadSession): void {
  const holder: HolderOf = (request, agent) => {
    const { actor, name } = session.callerOf(request);
    return { by: actor, agent: agent ?? lockName(name) };
  };
  designScope(app, session, (scope) => {
    readRoutes(scope, deps);
    writeRoutes(scope, deps, holder);
    createRoute(scope, deps, session);
  });
}
