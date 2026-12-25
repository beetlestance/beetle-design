/* The code exchange: the one place an MCP sign-in makes a token. Everything is checked inside the
   transaction that writes it. A code works once; using it again revokes the token it made. A
   wrong detail ends the code too. */
import { createHash } from 'node:crypto';
import { hasAccess, ownerStanding, standingOf, type AccessState, type Standing } from '../domain/access.js';
import type { AuditEvent } from '../domain/audit.js';
import { localActor } from '../domain/people.js';
import { oauthLimits, oauthTokenName, type Authorization } from '../domain/oauth.js';
import { grantable, permissionWords, tokenLimits, type NewToken } from '../domain/tokens.js';
import type { Change } from '../ports/access.js';
import { auditOf, type AccessDeps } from './access-deps.js';

export type ExchangeDeps = Pick<AccessDeps, 'access' | 'now' | 'newId'>;

export interface CodeExchange {
  codeHash: string;
  clientId: string;
  /** The client's registered name. */
  clientName: string;
  redirectUri: string;
  verifier: string;
  resource: string | undefined;
  address: string;
  /** A new token's secret and hash, used only when the code holds. */
  secret: string;
  secretHash: string;
}

export type Exchanged = { ok: true; expiresIn: number } | { ok: false; error: 'invalid_grant' | 'invalid_target' };

const invalid: Exchanged = { ok: false, error: 'invalid_grant' };

const standingFor = (state: AccessState, owner: string | null): Standing | undefined => {
  if (owner === null || owner === localActor) return ownerStanding;
  const user = state.users.find((found) => found.actor === owner);
  const standing = user && standingOf(state, user);
  return standing && hasAccess(standing) ? standing : undefined;
};

/** An audit row of a request that has no session: the person who approved, from this address. */
function event(
  deps: ExchangeDeps,
  found: Authorization,
  address: string,
  fields: { action: 'token_issued' | 'token_revoked'; target: string; detail: string },
): AuditEvent {
  const editor = { actor: found.actor ?? localActor, standing: ownerStanding, address };
  return { ...auditOf(deps, editor, { kind: 'token', ...fields }), owner: found.owner };
}

/** A code seen again: the token it made goes, if it is still live. */
function replayed(deps: ExchangeDeps, state: AccessState, found: Authorization, address: string): Change<Exchanged> {
  const token = state.tokens.find((live) => live.id === found.tokenId);
  if (!token) return { writes: [], result: invalid };
  const audit = event(deps, found, address, {
    action: 'token_revoked',
    target: token.name,
    detail: `${token.name}: its sign-in code was used twice`,
  });
  return {
    writes: [{ revokeTokens: { ids: [token.id], at: deps.now().toISOString() } }, { audit }],
    result: invalid,
  };
}

/** Whether the request is the one the person approved (RFC 7636 S256). */
const matches = (found: Authorization, ex: CodeExchange): boolean =>
  found.clientId === ex.clientId &&
  found.redirectUri === ex.redirectUri &&
  createHash('sha256').update(ex.verifier, 'utf8').digest('base64url') === found.codeChallenge;

function issue(deps: ExchangeDeps, state: AccessState, found: Authorization, ex: CodeExchange): Change<Exchanged> {
  const spent: Change<Exchanged> = { writes: [{ dropAuthorization: found.id }], result: invalid };
  const standing = standingFor(state, found.owner);
  const held = state.tokens.filter((token) => token.owner === found.owner).length;
  if (!standing || held >= tokenLimits.perPerson) return spent;
  const now = deps.now();
  const expiresIn = oauthLimits.tokenDays * 86_400;
  const allowed = grantable(standing);
  const token: NewToken = {
    id: deps.newId(),
    owner: found.owner,
    name: oauthTokenName(ex.clientName),
    how: 'mcp',
    hint: ex.secret.slice(-4),
    hash: ex.secretHash,
    // What was approved, and still within the role.
    permissions: (found.permissions ?? ['read']).filter((permission) => allowed.includes(permission)),
    createdAt: now.toISOString(),
    expiresAt: new Date(now.getTime() + expiresIn * 1000).toISOString(),
    lastUsedAt: null,
    revokedAt: null,
  };
  const powers = token.permissions.map((permission) => permissionWords[permission]).join(', ');
  const audit = event(deps, found, ex.address, {
    action: 'token_issued',
    target: token.name,
    detail: `${token.name}: ${powers} · ${oauthLimits.tokenDays} days, by MCP sign-in`,
  });
  const used = { ...found, tokenId: token.id, expiresAt: new Date(now.getTime() + oauthLimits.usedMs).toISOString() };
  return {
    writes: [
      { addToken: token },
      { putAuthorization: used },
      { clientUsed: { id: found.clientId, until: token.expiresAt } },
      { audit },
    ],
    result: { ok: true, expiresIn },
  };
}

export function exchangeCode(deps: ExchangeDeps, ex: CodeExchange): Promise<Exchanged> {
  const now = deps.now().toISOString();
  return deps.access.authorization<Exchanged>(now, { codeHash: ex.codeHash }, (state, found) => {
    if (!found) return { writes: [], result: invalid };
    if (found.tokenId !== null) return replayed(deps, state, found, ex.address);
    const spent = (result: Exchanged) => ({ writes: [{ dropAuthorization: found.id }], result });
    if (found.expiresAt <= now || !matches(found, ex)) return spent(invalid);
    if (ex.resource !== undefined && ex.resource !== found.resource)
      return spent({ ok: false, error: 'invalid_target' });
    return issue(deps, state, found, ex);
  });
}
