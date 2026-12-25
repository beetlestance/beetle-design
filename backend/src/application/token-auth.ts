/* A request's token (decision 022, stage 3): who it acts as, read on every request, and what is
   recorded about its use. A token is its permissions within its person's current role. */
import { createHash } from 'node:crypto';
import { hasAccess, ownerStanding, standingOf, type Standing } from '../domain/access.js';
import type { AuditEvent } from '../domain/audit.js';
import { localActor } from '../domain/people.js';
import { secretPattern, tokenActor, type Token } from '../domain/tokens.js';
import type { AccessStore } from '../ports/access.js';
import type { TokenStore } from '../ports/tokens.js';

export interface TokenAuthDeps {
  tokens: TokenStore;
  access: AccessStore;
  /** Every project's id: only one that exists is written in a row. */
  projects: () => Promise<{ id: string }[]>;
  /** A local installation has no members: only the Owner's tokens work there. */
  local: boolean;
  now: () => Date;
  newId: () => string;
}

export type TokenFailure = 'unknown' | 'revoked' | 'expired' | 'no_access';

export type Authenticated =
  { ok: true; token: Token; standing: Standing } | { ok: false; failure: TokenFailure; token?: Token };

export const secretHash = (secret: string): string => createHash('sha256').update(secret, 'utf8').digest('hex');

async function standingFor(deps: TokenAuthDeps, owner: string | null): Promise<Standing | undefined> {
  if (owner === null || owner === localActor) return ownerStanding;
  if (deps.local) return undefined;
  const state = await deps.access.stateFor(owner);
  const user = state.users[0];
  const standing = user && standingOf(state, user);
  return standing && hasAccess(standing) ? standing : undefined;
}

export async function authenticate(deps: TokenAuthDeps, secret: string): Promise<Authenticated> {
  const token = secretPattern.test(secret) ? await deps.tokens.byHash(secretHash(secret)) : undefined;
  if (!token) return { ok: false, failure: 'unknown' };
  if (token.revokedAt !== null) return { ok: false, failure: 'revoked', token };
  if (token.expiresAt <= deps.now().toISOString()) return { ok: false, failure: 'expired', token };
  const standing = await standingFor(deps, token.owner);
  return standing ? { ok: true, token, standing } : { ok: false, failure: 'no_access', token };
}

const row = (
  token: Token | undefined,
  fields: Omit<AuditEvent, 'kind' | 'actor' | 'target' | 'count'>,
): AuditEvent => ({
  ...fields,
  kind: 'token',
  actor: token ? tokenActor(token.id) : null,
  target: token?.name ?? null,
  count: 1,
});

/** Keeps the last use to the minute, and one row for a token's first use of a (UTC) day from an
    address. */
export async function recordUse(deps: TokenAuthDeps, token: Token, address: string): Promise<void> {
  const now = deps.now().toISOString();
  const minute = `${now.slice(0, 16)}:00.000Z`;
  if (token.lastUsedAt === null || token.lastUsedAt < minute) await deps.tokens.used(token.id, minute);
  const id = secretHash(`use\n${token.id}\n${address}\n${now.slice(0, 10)}`).slice(0, 32);
  if (await deps.tokens.recorded(id)) return;
  const fields = { id, at: now, action: 'token_first_use' as const, project: null, address };
  await deps.tokens.record(row(token, { ...fields, outcome: 'ok', detail: null, repeatKey: null }));
}

export interface RefusedUse {
  token: Token | undefined;
  /** What was refused and why; never anything the request sent. */
  detail: string;
  project: string | null;
  address: string;
}

/** A refused use; repeats of the same refusal within a day are one counted row. */
export async function recordRefused(deps: TokenAuthDeps, refused: RefusedUse): Promise<void> {
  const { token, detail, address } = refused;
  // A path may name anything: a row, and its count, only for a project that exists.
  const named = refused.project;
  const project = named && (await deps.projects()).some((found) => found.id === named) ? named : null;
  const fields = { id: deps.newId(), at: deps.now().toISOString(), action: 'token_refused' as const };
  const repeatKey = `token|${token?.id ?? address}|${detail}|${project ?? ''}`;
  await deps.tokens.record(row(token, { ...fields, project, address, outcome: 'refused', detail, repeatKey }));
}

/** One row for each token that has expired since the last look. */
export const recordExpired = (deps: Pick<TokenAuthDeps, 'tokens' | 'now' | 'newId'>): Promise<void> =>
  deps.tokens.recordExpired(deps.now().toISOString(), (token) =>
    row(token, {
      id: deps.newId(),
      at: token.expiresAt,
      action: 'token_expired',
      project: null,
      address: null,
      outcome: 'ok',
      detail: token.name,
      repeatKey: null,
    }),
  );
