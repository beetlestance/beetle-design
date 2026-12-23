/* The token path of the guard (decision 022, stage 3): a request with `Authorization` is checked as
   its token alone, never its cookie. The route says whether tokens are admitted and which
   permission they need; the person's role is then checked as for a session. */
import type { FastifyReply, FastifyRequest } from 'fastify';
import { authenticate, recordRefused, recordUse, type TokenAuthDeps } from '../../../application/token-auth.js';
import { permissionWords, tokenActor, type Token } from '../../../domain/tokens.js';
import type { RateLimiter } from '../../../ports/transient-state.js';
import { declarationOf, refusalOf, type AccessRefusal } from '../route-access.js';
import { client, type Caller } from './accounts.js';

export const failuresPerMinute = 60;

/** Whether `Authorization` uses the Bearer scheme, the only one that selects the token path. */
export const isBearer = (header: string | undefined): boolean => /^Bearer(\s|$)/i.test(header ?? '');

const refusal = (status: number, error: string, message: string): AccessRefusal => ({ status, error, message });
const send = (reply: FastifyReply, { status, error, message }: AccessRefusal) =>
  reply.code(status).send({ error, message });

const required = refusal(401, 'token_required', 'Send a token as "Authorization: Bearer <token>".');
const invalid = refusal(
  401,
  'token_invalid',
  'That token is not valid here: it is unknown, revoked or expired, or its person has no access.',
);
const tooMany = refusal(429, 'too_many_attempts', 'Too many refused tokens; wait a minute.');
const sessionOnly = refusal(403, 'token_not_allowed', 'A token cannot do that; sign in in a browser.');

const why = {
  unknown: 'Unknown token',
  revoked: 'Revoked token',
  expired: 'Expired token',
  no_access: 'Its person has no access',
};

interface Parts {
  deps: TokenAuthDeps;
  failures: RateLimiter;
  known: WeakMap<FastifyRequest, { caller: Caller }>;
}

interface Refused {
  token: Token | undefined;
  answer: AccessRefusal;
  reason: string;
}

/** The project the path names, when it is one the refusal may record. */
const projectOf = (request: FastifyRequest, answer: AccessRefusal) => {
  const { project } = (request.params ?? {}) as { project?: string };
  return answer.error === 'forbidden_role' || answer.error === 'token_permission' ? (project ?? null) : null;
};

export function bearer({ deps, failures, known }: Parts) {
  /** Records a refused use. A known token is counted by itself and anything else by address, so
      junk from an address neither hides a token's refusals nor turns its neighbours' into 429.
      Past the limit nothing is recorded. */
  const refused = async (request: FastifyRequest, { token, answer, reason }: Refused): Promise<AccessRefusal> => {
    const address = client(request);
    if (!(await failures.allow(token ? `token:${token.id}` : `ip:${address}`))) return tooMany;
    const route = `${request.method} ${request.routeOptions.url ?? ''}`;
    const project = projectOf(request, answer);
    // The route's pattern, never the address asked for.
    await recordRefused(deps, { token, detail: `${route}: ${reason}`, project, address });
    return answer;
  };

  /** Why the route does not take this token's permissions or its person's role. */
  const routeRefusal = (request: FastifyRequest, token: Token, caller: Caller) => {
    const declaration = declarationOf(request.method, request.routeOptions.url);
    if (!declaration?.token) return { answer: sessionOnly, reason: 'tokens cannot do this' };
    if (!token.permissions.includes(declaration.token)) {
      const words = permissionWords[declaration.token];
      const message = `This token does not have the ${words} permission.`;
      return { answer: refusal(403, 'token_permission', message), reason: `no ${words} permission` };
    }
    const { project } = (request.params ?? {}) as { project?: string };
    const answer = refusalOf(declaration, caller.standing, project);
    return answer && { answer, reason: 'its person’s role does not reach' };
  };

  const guard = async (request: FastifyRequest, reply: FastifyReply) => {
    const header = request.headers.authorization ?? '';
    const secret = header.slice('Bearer'.length).trim();
    if (!secret) return send(reply, required);
    const found = await authenticate(deps, secret);
    if (!found.ok)
      return send(reply, await refused(request, { token: found.token, answer: invalid, reason: why[found.failure] }));
    const { token, standing } = found;
    const address = client(request);
    const caller: Caller = { actor: tokenActor(token.id), name: token.name, standing, address, token };
    const no = routeRefusal(request, token, caller);
    if (no) return send(reply, await refused(request, { token, ...no }));
    await recordUse(deps, token, address);
    known.set(request, { caller });
    return undefined;
  };

  /** A refusal a route made itself, for a token's request. */
  const refusedByRoute = async (request: FastifyRequest, answer: AccessRefusal) => {
    const token = known.get(request)?.caller.token;
    if (token) await refused(request, { token, answer, reason: 'its person’s role does not reach' });
  };

  return { guard, refusedByRoute };
}
