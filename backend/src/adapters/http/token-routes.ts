/* Personal access tokens (decision 022, stage 3). Behind the session guard and never a token's:
   everyone manages their own; `?all=1` lists everyone's for the Owner and Admins. */
import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import { checkTokenRequest } from '@beetle-design/contracts';
import { createToken, listTokens, revokeToken, type TokenDeps } from '../../application/tokens.js';
import type { Editor } from '../../application/access-deps.js';
import { secretHash } from '../../application/token-auth.js';
import { runsInstallation } from '../../domain/access.js';
import type { Outcome } from '../../domain/upload.js';
import { newAccessToken } from './session/secrets.js';
import { forbiddenRole } from './route-access.js';

const path = '/api/v1/tokens';
const idPattern = /^[a-z0-9-]{1,40}$/;
const cursorPattern = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z,[a-z0-9-]{1,40}$/;

const error = (code: string, message: string) => ({ error: code, message });
const invalid = (reply: FastifyReply, message: string) => reply.code(400).send(error('invalid_request', message));
const refuse = (reply: FastifyReply, outcome: Extract<Outcome<unknown>, { ok: false }>) =>
  reply.code(outcome.failure.status).send(error(outcome.failure.error, outcome.failure.message));

/** `all` and `cursor`, each at most once and well formed; undefined otherwise. */
function readQuery(query: Record<string, unknown>) {
  const known = Object.entries(query).every(
    ([name, value]) =>
      typeof value === 'string' && (name === 'all' ? value === '1' : name === 'cursor' && cursorPattern.test(value)),
  );
  if (!known) return undefined;
  const { all, cursor } = query as { all?: string; cursor?: string };
  return { all: all === '1', ...(cursor === undefined ? {} : { cursor }) };
}

export interface TokenRouteDeps extends TokenDeps {
  editorOf: (request: FastifyRequest) => Editor;
  allowCreate: (actor: string) => Promise<boolean>;
}

/** New tokens a person may make in a minute. */
export const tokenCreatesPerMinute = 20;

export function tokenRoutes(app: FastifyInstance, deps: TokenRouteDeps): void {
  app.get(path, async (request, reply) => {
    const query = readQuery((request.query ?? {}) as Record<string, unknown>);
    if (!query) return invalid(reply, 'Ask with all=1 or a cursor.');
    const editor = deps.editorOf(request);
    if (query.all && !runsInstallation(editor.standing))
      return reply.code(forbiddenRole.status).send(error(forbiddenRole.error, forbiddenRole.message));
    return listTokens(deps, editor, query);
  });

  app.post(path, async (request, reply) => {
    const body = checkTokenRequest(request.body);
    if (!body.ok) return invalid(reply, body.errors.slice(0, 5).join('; ').slice(0, 1000));
    const editor = deps.editorOf(request);
    if (!(await deps.allowCreate(editor.actor)))
      return reply.code(429).send(error('too_many_attempts', 'Too many new tokens; wait a minute.'));
    const secret = newAccessToken();
    const outcome = await createToken(deps, editor, body.value, { secret, hash: secretHash(secret) });
    return outcome.ok ? reply.code(201).send(outcome.value) : refuse(reply, outcome);
  });

  app.delete<{ Params: { id: string } }>(`${path}/:id`, async (request, reply) => {
    if (!idPattern.test(request.params.id)) return invalid(reply, 'Name a token by its id.');
    const outcome = await revokeToken(deps, deps.editorOf(request), request.params.id);
    return outcome.ok ? reply.code(204).send() : refuse(reply, outcome);
  });
}
