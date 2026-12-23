/* A service account's request (decision 022, stage 3): a Bearer that is not a `bd_` token is a
   client-credentials JWT, verified against the configured issuer, then matched to a registered
   account whose permissions the route must admit. Refusals are counted like a token's: by account,
   by unregistered machine, and by address for anything the provider did not sign. */
import { createHash } from 'node:crypto';
import type { FastifyReply, FastifyRequest } from 'fastify';
import {
  authenticateMachine,
  recordMachineRefused,
  recordMachineUse,
  type MachineAuthDeps,
  type MachineFailure,
} from '../../../application/machine-auth.js';
import { machineStanding, serviceActor, type ServiceAccount } from '../../../domain/machines.js';
import type { MachineClaims, MachineVerifier } from '../../../ports/machine-tokens.js';
import type { RateLimiter } from '../../../ports/transient-state.js';
import type { AccessRefusal } from '../route-access.js';
import { client, type Caller } from './accounts.js';
import { projectOf, refusal, routeRefusal, send, type Known } from './bearer-answers.js';

export interface MachineParts {
  deps: MachineAuthDeps;
  verifier: MachineVerifier;
  failures: RateLimiter;
  known: Known;
}

/** Three base64url parts, the last one empty for an unsigned token, and never a `bd_` secret. */
const jwtShape = /^[\w-]+\.[\w-]+\.[\w-]*$/;
export const isMachineToken = (secret: string): boolean =>
  !/^bdp?_/.test(secret) && secret.length <= 8192 && jwtShape.test(secret);

const answers: Record<MachineFailure, { answer: AccessRefusal; reason: string }> = {
  invalid: {
    answer: refusal(401, 'token_invalid', 'That provider token is not valid here.'),
    reason: 'Invalid provider token',
  },
  person: {
    answer: refusal(401, 'token_invalid', 'That provider token is not valid here.'),
    reason: 'A person’s provider token',
  },
  unregistered: {
    answer: refusal(403, 'machine_not_registered', 'No service account is registered for this machine.'),
    reason: 'Machine not registered',
  },
  disabled: {
    answer: refusal(403, 'machine_disabled', 'This service account is disabled.'),
    reason: 'Disabled service account',
  },
  client: {
    answer: refusal(403, 'machine_client_mismatch', 'This token’s client is not the service account’s.'),
    reason: 'Another client ID',
  },
};

/** A project that does not exist, or none named: a machine creates none. */
const outside = 'no project it reaches';
const unavailable = refusal(503, 'provider_unavailable', 'The sign-in provider’s keys cannot be read; try again.');
const tooMany = refusal(429, 'too_many_attempts', 'Too many refused tokens; wait a minute.');

const shortHash = (value: string) => createHash('sha256').update(value, 'utf8').digest('hex').slice(0, 16);

interface Refused {
  answer: AccessRefusal;
  reason: string;
  account?: ServiceAccount | undefined;
  /** A verified machine with no account: counted by itself and listed as seen. */
  unregistered?: MachineClaims | undefined;
}

const limitKey = (request: FastifyRequest, issuer: string, { account, unregistered }: Refused) => {
  if (account) return `sa:${account.id}`;
  return unregistered ? `sa-seen:${shortHash(`${issuer}\n${unregistered.subject}`)}` : `ip:${client(request)}`;
};

export function machineBearer({ deps, verifier, failures, known }: MachineParts) {
  /** Counts and records a refusal; past the limit nothing is recorded. */
  const refused = async (request: FastifyRequest, refusedUse: Refused): Promise<AccessRefusal> => {
    const { answer, reason, account, unregistered } = refusedUse;
    if (!(await failures.allow(limitKey(request, verifier.issuer, refusedUse)))) return tooMany;
    const route = `${request.method} ${request.routeOptions.url ?? ''}`;
    await recordMachineRefused(deps, {
      account,
      unregistered: unregistered && { ...unregistered, issuer: verifier.issuer },
      detail: `${route}: ${reason}`,
      project: projectOf(request, answer),
      address: client(request),
    });
    return answer;
  };

  const guard = async (request: FastifyRequest, reply: FastifyReply, secret: string) => {
    const verdict = await verifier.verify(secret);
    if (!verdict.ok) {
      if (verdict.reason === 'provider_unavailable') return send(reply, unavailable);
      return send(reply, await refused(request, answers.invalid));
    }
    const found = await authenticateMachine(deps, verifier.issuer, verdict.claims);
    if (!found.ok) {
      const unregistered = found.failure === 'unregistered' ? verdict.claims : undefined;
      return send(reply, await refused(request, { ...answers[found.failure], account: found.account, unregistered }));
    }
    const { account } = found;
    const standing = machineStanding(account.permissions, await deps.machines.projectIds());
    const no = routeRefusal(request, { permissions: account.permissions, standing, outside });
    if (no) return send(reply, await refused(request, { ...no, account }));
    await recordMachineUse(deps, account, client(request));
    const caller: Caller = {
      actor: serviceActor(account.id),
      name: account.name,
      standing,
      address: client(request),
      machine: account.id,
      permissions: account.permissions,
    };
    known.set(request, { caller });
    return undefined;
  };

  /** A refusal a route made itself, for a service account's request. */
  const refusedByRoute = async (request: FastifyRequest, answer: AccessRefusal, id: string) => {
    const account = (await deps.machines.accounts()).find((found) => found.id === id);
    if (account) await refused(request, { account, answer, reason: outside });
  };

  return { guard, refusedByRoute };
}
