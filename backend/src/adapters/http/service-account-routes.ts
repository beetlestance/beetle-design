/* Service accounts (decision 022, stage 3). Behind the session guard, for the Owner and Admins;
   never a token's or a machine's. */
import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import { checkServiceAccountPatchRequest, checkServiceAccountRequest } from '@beetle-design/contracts';
import type { Editor } from '../../application/access-deps.js';
import {
  changeMachine,
  createMachine,
  deleteMachine,
  listMachines,
  listSeen,
  type MachineAdminDeps,
} from '../../application/service-accounts.js';
import type { Outcome } from '../../domain/upload.js';

const path = '/api/v1/service-accounts';
const idPattern = /^[a-z0-9-]{1,40}$/;

const error = (code: string, message: string) => ({ error: code, message });
const invalid = (reply: FastifyReply, errors: string[]) =>
  reply.code(400).send(error('invalid_request', errors.slice(0, 5).join('; ').slice(0, 1000)));
const refuse = (reply: FastifyReply, outcome: Extract<Outcome<unknown>, { ok: false }>) =>
  reply.code(outcome.failure.status).send(error(outcome.failure.error, outcome.failure.message));
const badId = (reply: FastifyReply) => invalid(reply, ['Name a service account by its id.']);

export interface MachineRouteDeps extends MachineAdminDeps {
  editorOf: (request: FastifyRequest) => Editor;
}

type One = { Params: { id: string } };

export function serviceAccountRoutes(app: FastifyInstance, deps: MachineRouteDeps): void {
  app.get(path, async () => ({
    enabled: deps.issuer !== undefined,
    provider: deps.issuer === undefined ? null : { host: new URL(deps.issuer).host, issuer: deps.issuer },
    accounts: await listMachines(deps),
  }));

  app.get(`${path}/seen`, async () => ({ machines: await listSeen(deps) }));

  app.post(path, async (request, reply) => {
    const body = checkServiceAccountRequest(request.body);
    if (!body.ok) return invalid(reply, body.errors);
    const outcome = await createMachine(deps, deps.editorOf(request), body.value);
    return outcome.ok ? reply.code(201).send(outcome.value) : refuse(reply, outcome);
  });

  app.patch<One>(`${path}/:id`, async (request, reply) => {
    if (!idPattern.test(request.params.id)) return badId(reply);
    const body = checkServiceAccountPatchRequest(request.body);
    if (!body.ok) return invalid(reply, body.errors);
    const outcome = await changeMachine(deps, deps.editorOf(request), request.params.id, body.value);
    return outcome.ok ? reply.code(200).send(outcome.value) : refuse(reply, outcome);
  });

  app.delete<One>(`${path}/:id`, async (request, reply) => {
    if (!idPattern.test(request.params.id)) return badId(reply);
    const outcome = await deleteMachine(deps, deps.editorOf(request), request.params.id);
    return outcome.ok ? reply.code(204).send() : refuse(reply, outcome);
  });
}
