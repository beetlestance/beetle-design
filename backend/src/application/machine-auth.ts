/* A verified machine's request (decision 022, stage 3): which service account it is, and what is
   recorded about its use. The account is read on every request. */
import { createHash } from 'node:crypto';
import type { AuditEvent } from '../domain/audit.js';
import { machineLimits, sameIssuer, serviceActor, type SeenMachine, type ServiceAccount } from '../domain/machines.js';
import type { MachineClaims } from '../ports/machine-tokens.js';
import type { MachineStore } from '../ports/machines.js';
import type { TokenStore } from '../ports/tokens.js';

export interface MachineAuthDeps {
  machines: MachineStore;
  /** Where audit rows go. */
  events: Pick<TokenStore, 'record' | 'recorded'>;
  now: () => Date;
  newId: () => string;
}

export type MachineFailure = 'invalid' | 'person' | 'unregistered' | 'disabled' | 'client';

export type MachineAuthenticated =
  { ok: true; account: ServiceAccount } | { ok: false; failure: MachineFailure; account?: ServiceAccount };

/** Refuses a subject that has signed in as a person. That catches a person's token only where the
    provider gives them the same `sub` for every client; with pairwise or sector subjects it looks
    like an unregistered machine, so an Admin registers only clients they know. */
export async function authenticateMachine(
  deps: Pick<MachineAuthDeps, 'machines'>,
  issuer: string,
  claims: MachineClaims,
): Promise<MachineAuthenticated> {
  const people = await deps.machines.personIssuers(claims.subject);
  if (people.some((found) => sameIssuer(found, issuer))) return { ok: false, failure: 'person' };
  const account = await deps.machines.find(issuer, claims.subject);
  if (!account) return { ok: false, failure: 'unregistered' };
  if (account.disabled) return { ok: false, failure: 'disabled', account };
  if (account.clientId !== null && !claims.clients.includes(account.clientId))
    return { ok: false, failure: 'client', account };
  return { ok: true, account };
}

const shortHash = (value: string) => createHash('sha256').update(value, 'utf8').digest('hex').slice(0, 32);

/** Keeps the last use to the minute, and one row for an account's first use of a (UTC) day from an
    address, as for a token. */
export async function recordMachineUse(deps: MachineAuthDeps, account: ServiceAccount, address: string) {
  const now = deps.now().toISOString();
  const minute = `${now.slice(0, 16)}:00.000Z`;
  if (account.lastUsedAt === null || account.lastUsedAt < minute) await deps.machines.used(account.id, minute);
  const id = shortHash(`use\n${serviceActor(account.id)}\n${address}\n${now.slice(0, 10)}`);
  if (await deps.events.recorded(id)) return;
  await deps.events.record({
    id,
    at: now,
    kind: 'token',
    action: 'token_first_use',
    actor: serviceActor(account.id),
    target: account.name,
    project: null,
    address,
    outcome: 'ok',
    detail: null,
    repeatKey: null,
    count: 1,
  });
}

export interface RefusedMachine {
  account: ServiceAccount | undefined;
  unregistered: (MachineClaims & { issuer: string }) | undefined;
  /** What was refused and why; never anything the request sent. */
  detail: string;
  project: string | null;
  address: string;
}

async function remember(deps: MachineAuthDeps, machine: NonNullable<RefusedMachine['unregistered']>) {
  const now = deps.now();
  const seen: Omit<SeenMachine, 'refused' | 'firstSeenAt'> = {
    issuer: machine.issuer,
    subject: machine.subject,
    clientId: machine.clients[0] ?? null,
    lastSeenAt: now.toISOString(),
  };
  await deps.machines.saw(seen, new Date(now.getTime() - machineLimits.seenDays * 24 * 3_600_000).toISOString());
}

/** The row of one refusal, counted with its repeats. */
function refusalRow(deps: MachineAuthDeps, refused: RefusedMachine, project: string | null): AuditEvent {
  const { account, unregistered, detail, address } = refused;
  // The subject only as a hash: some providers use an email there.
  const who = account?.id ?? (unregistered ? shortHash(unregistered.subject) : address);
  return {
    id: deps.newId(),
    at: deps.now().toISOString(),
    kind: 'token',
    action: 'machine_refused',
    actor: account ? serviceActor(account.id) : null,
    target: account?.name ?? null,
    project,
    address,
    outcome: 'refused',
    detail,
    repeatKey: `machine|${who}|${detail}|${project ?? ''}`,
    count: 1,
  };
}

/** A refused use; repeats of the same refusal within a day are one counted row. An unregistered
    machine is also listed, ready to register. */
export async function recordMachineRefused(deps: MachineAuthDeps, refused: RefusedMachine): Promise<void> {
  if (refused.unregistered) await remember(deps, refused.unregistered);
  // A path may name anything: a row, and its count, only for a project that exists.
  const named = refused.project;
  const project = named && (await deps.machines.projects()).some((found) => found.id === named) ? named : null;
  await deps.events.record(refusalRow(deps, refused, project));
}
