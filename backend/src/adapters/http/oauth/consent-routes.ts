/* The consent screen's two calls. Behind the session guard and never a token's: the answer needs
   the session's CSRF token and exact Origin, and names only the permissions; everything else is
   the pending request's own. */
import { createHash, randomBytes } from 'node:crypto';
import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import { checkConsentRequest, type ConsentRequest } from '@beetle-design/contracts';
import type { Editor } from '../../../application/access-deps.js';
import { approveRequest, denyRequest, describeRequest, type ConsentDeps } from '../../../application/oauth-consent.js';
import type { Outcome } from '../../../domain/upload.js';

const path = '/api/v1/oauth/requests/:id';
const idPattern = /^[A-Za-z0-9_-]{43}$/;

export interface ConsentRouteDeps extends ConsentDeps {
  editorOf: (request: FastifyRequest) => Editor;
  /** The new-token limit: an approval makes one. */
  allowCreate: (actor: string) => Promise<boolean>;
}

const error = (code: string, message: string) => ({ error: code, message });
const send = <T>(reply: FastifyReply, outcome: Outcome<T>) =>
  outcome.ok
    ? reply.send(outcome.value)
    : reply.code(outcome.failure.status).send(error(outcome.failure.error, outcome.failure.message));

async function decide(deps: ConsentRouteDeps, editor: Editor, id: string, body: ConsentRequest) {
  const found = await deps.oauth.request(id);
  const client = found && (await deps.oauth.client(found.clientId));
  // The transaction checks the request again; the name is only for its audit row.
  const name = client?.name ?? 'An app';
  if (body.decision === 'deny') return denyRequest(deps, editor, { id, client: name });
  const code = randomBytes(32).toString('base64url');
  const codeHash = createHash('sha256').update(code, 'utf8').digest('hex');
  return approveRequest(deps, editor, { id, client: name, code, codeHash }, body.permissions ?? []);
}

export function consentRoutes(app: FastifyInstance, deps: ConsentRouteDeps): void {
  app.get<{ Params: { id: string } }>(path, async (request, reply) => {
    const { id } = request.params;
    if (!idPattern.test(id)) return reply.code(400).send(error('invalid_request', 'That is not a sign-in request.'));
    return send(reply, await describeRequest(deps, deps.editorOf(request), id));
  });

  app.post<{ Params: { id: string } }>(path, async (request, reply) => {
    const { id } = request.params;
    const body = checkConsentRequest(request.body);
    if (!idPattern.test(id) || !body.ok)
      return reply.code(400).send(error('invalid_request', 'Approve or deny a sign-in request.'));
    const editor = deps.editorOf(request);
    if (body.value.decision === 'approve' && !(await deps.allowCreate(editor.actor)))
      return reply.code(429).send(error('too_many_attempts', 'Too many new tokens; wait a minute.'));
    return send(reply, await decide(deps, editor, id, body.value));
  });
}
