/* What the two credentials of the token path share: a personal access token's and a service
   account's refusals against a route. */
import type { FastifyReply, FastifyRequest } from 'fastify';
import type { Standing } from '../../../domain/access.js';
import { permissionWords, type TokenPermission } from '../../../domain/tokens.js';
import { declarationOf, refusalOf, type AccessRefusal } from '../route-access.js';
import type { Caller } from './accounts.js';

/** The requests the token path let through. */
export type Known = WeakMap<FastifyRequest, { caller: Caller }>;

export const refusal = (status: number, error: string, message: string): AccessRefusal => ({ status, error, message });
export const send = (reply: FastifyReply, { status, error, message }: AccessRefusal) =>
  reply.code(status).send({ error, message });

const sessionOnly = refusal(403, 'token_not_allowed', 'A token cannot do that; sign in in a browser.');

/** The project the path names, when it is one the refusal may record. */
export const projectOf = (request: FastifyRequest, answer: AccessRefusal): string | null => {
  const { project } = (request.params ?? {}) as { project?: string };
  return answer.error === 'forbidden_role' || answer.error === 'token_permission' ? (project ?? null) : null;
};

/** Why the route does not take these permissions, or what the credential holds on the project. */
export function routeRefusal(
  request: FastifyRequest,
  { permissions, standing, outside }: { permissions: readonly TokenPermission[]; standing: Standing; outside: string },
) {
  const declaration = declarationOf(request.method, request.routeOptions.url);
  if (!declaration?.token) return { answer: sessionOnly, reason: 'tokens cannot do this' };
  if (!permissions.includes(declaration.token)) {
    const words = permissionWords[declaration.token];
    const message = `This token does not have the ${words} permission.`;
    return { answer: refusal(403, 'token_permission', message), reason: `no ${words} permission` };
  }
  const { project } = (request.params ?? {}) as { project?: string };
  const answer = refusalOf(declaration, standing, project);
  return answer && { answer, reason: outside };
}
