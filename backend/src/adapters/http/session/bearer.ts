/* The token path of the guard (decision 022, stage 3): a request with `Authorization` is checked as
   its token alone, never its cookie. The route says whether tokens are admitted and which
   permission they need; the person's role is then checked as for a session. */
import type { FastifyReply, FastifyRequest } from 'fastify';
import { authenticate, recordRefused, recordUse, type TokenAuthDeps } from '../../../application/token-auth.js';
import { tokenActor, type Token } from '../../../domain/tokens.js';
import type { RateLimiter } from '../../../ports/transient-state.js';
import type { AccessRefusal } from '../route-access.js';
import { client, type Caller } from './accounts.js';
import { isMachineToken, machineBearer, type MachineParts } from './machine-bearer.js';
import { projectOf, refusal, routeRefusal, send, type Known } from './bearer-answers.js';

export const failuresPerMinute = 60;

/** Whether `Authorization` uses the Bearer scheme, the only one that selects the token path. */
export const isBearer = (header: string | undefined): boolean => /^Bearer(\s|$)/i.test(header ?? '');

const required = refusal(401, 'token_required', 'Send a token as "Authorization: Bearer <token>".');
const invalid = refusal(
  401,
  'token_invalid',
  'That token is not valid here: it is unknown, revoked or expired, or its person has no access.',
);
const tooMany = refusal(429, 'too_many_attempts', 'Too many refused tokens; wait a minute.');

const outOfRole = 'its person’s role does not reach';

const why = {
  unknown: 'Unknown token',
  revoked: 'Revoked token',
  expired: 'Expired token',
  no_access: 'Its person has no access',
};

interface Parts {
  deps: TokenAuthDeps;
  failures: RateLimiter;
  known: Known;
  /** Set when service accounts are on. */
  machines?: MachineParts;
}

interface Refused {
  token: Token | undefined;
  answer: AccessRefusal;
  reason: string;
}

export function bearer({ deps, failures, known, machines }: Parts) {
  const machine = machines && machineBearer(machines);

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

  const guard = async (request: FastifyRequest, reply: FastifyReply) => {
    const header = request.headers.authorization ?? '';
    const secret = header.slice('Bearer'.length).trim();
    if (!secret) return send(reply, required);
    if (machine && isMachineToken(secret)) return machine.guard(request, reply, secret);
    const found = await authenticate(deps, secret);
    if (!found.ok)
      return send(reply, await refused(request, { token: found.token, answer: invalid, reason: why[found.failure] }));
    const { token, standing } = found;
    const address = client(request);
    const { name, permissions } = token;
    const caller: Caller = { actor: tokenActor(token.id), name, standing, address, token, permissions };
    const no = routeRefusal(request, { permissions: token.permissions, standing, outside: outOfRole });
    if (no) return send(reply, await refused(request, { token, ...no }));
    await recordUse(deps, token, address);
    known.set(request, { caller });
    return undefined;
  };

  /** A refusal a route made itself, for a token's request. */
  const refusedByRoute = async (request: FastifyRequest, answer: AccessRefusal) => {
    const caller = known.get(request)?.caller;
    if (caller?.machine !== undefined) await machine?.refusedByRoute(request, answer, caller.machine);
    const token = caller?.token;
    if (token) await refused(request, { token, answer, reason: outOfRole });
  };

  return { guard, refusedByRoute };
}
