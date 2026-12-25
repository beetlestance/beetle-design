/* Listing, creating and revoking personal access tokens (decision 022, stage 3). A person manages
   their own; the installation's Admins see and revoke everyone's and never see a secret. Each
   change and its audit row are planned from the state and applied in one transaction. */
import {
  hasAccess,
  noStanding,
  runsInstallation,
  standingOf,
  type AccessState,
  type Standing,
} from '../domain/access.js';
import { directoryOf, personOf } from '../domain/people.js';
import {
  grantable,
  permissionWords,
  tokenLimits,
  tokenName,
  tokenPermissions,
  type NewToken,
  type Token,
  type TokenPermission,
} from '../domain/tokens.js';
import { fail, type Outcome } from '../domain/upload.js';
import type { Change } from '../ports/access.js';
import type { TokenStore } from '../ports/tokens.js';
import { auditOf, type AccessDeps, type Editor } from './access-deps.js';

export interface TokenDeps extends Pick<AccessDeps, 'access' | 'now' | 'newId'> {
  tokens: TokenStore;
}

/** Whose a person's tokens are stored as: the installation's Owner's as null. */
export const ownerKey = (editor: Pick<Editor, 'actor' | 'standing'>): string | null =>
  editor.standing.installation === 'owner' ? null : editor.actor;

/** A token as listed: never its hash. */
function view(token: Token, person: string, mine: string | null) {
  const { id, name, how, hint, permissions, createdAt, expiresAt, lastUsedAt, owner } = token;
  const yours = owner === mine;
  // The Owner's tokens (held with no owner) are the Owner's alone to revoke.
  const revocable = yours || owner !== null;
  return { id, name, how, hint, permissions, createdAt, expiresAt, lastUsedAt, person, yours, revocable };
}

export interface TokenListRequest {
  all: boolean;
  /** `createdAt,id` of the last row already read. */
  cursor?: string;
}

export async function listTokens(deps: TokenDeps, editor: Editor, request: TokenListRequest) {
  const [createdAt, id] = request.cursor?.split(',') ?? [];
  const mine = ownerKey(editor);
  const found = await deps.tokens.list({
    ...(request.all ? {} : { owner: mine }),
    now: deps.now().toISOString(),
    ...(createdAt && id ? { before: { createdAt, id } } : {}),
    limit: tokenLimits.page + 1,
  });
  const directory = directoryOf(await deps.access.users());
  const personFor = (owner: string | null) => {
    const actor = owner ?? directory.owner;
    return actor === undefined ? 'Owner' : personOf(actor, directory).name;
  };
  const page = found.slice(0, tokenLimits.page);
  const last = page.at(-1);
  return {
    tokens: page.map((token) => view(token, personFor(token.owner), mine)),
    next: found.length > page.length && last ? `${last.createdAt},${last.id}` : null,
  };
}

/** What the person holds in this transaction: an access change may have landed since the request
    began. */
export function standingNow(state: AccessState, editor: Editor): Standing | undefined {
  if (editor.standing.installation === 'owner') return editor.standing;
  const user = state.users.find((found) => found.actor === editor.actor);
  const standing = user && standingOf(state, user);
  return standing && hasAccess(standing) ? standing : undefined;
}

/** The editor as this transaction finds them. A request's body may be held for minutes, so no
    change is judged on what they held when it began. */
export const editorNow = (state: AccessState, editor: Editor): Editor => ({
  ...editor,
  standing: standingNow(state, editor) ?? noStanding,
});

export interface TokenRequest {
  name: string;
  permissions?: readonly TokenPermission[];
  days?: number;
}

export interface TokenSecret {
  secret: string;
  hash: string;
}

interface Creation {
  editor: Editor;
  token: NewToken;
  days: number;
}

const refused = <T>(result: Outcome<T>): Change<Outcome<T>> => ({ writes: [], result });

function createPlan(deps: TokenDeps, state: AccessState, { editor, token, days }: Creation): Change<Outcome<NewToken>> {
  const standing = standingNow(state, editor);
  if (!standing) return refused(fail(403, 'forbidden_role', 'Your role cannot do that here.'));
  const over = token.permissions.find((permission) => !grantable(standing).includes(permission));
  if (over)
    return refused(
      fail(403, 'forbidden_role', `Your role cannot give a token the ${permissionWords[over]} permission.`),
    );
  const held = state.tokens.filter((found) => found.owner === token.owner);
  if (held.length >= tokenLimits.perPerson)
    return refused(fail(409, 'token_limit', `You have ${tokenLimits.perPerson} tokens; revoke one first.`));
  const powers = token.permissions.map((permission) => permissionWords[permission]).join(', ');
  const event = auditOf(deps, editor, {
    kind: 'token',
    action: 'token_created',
    target: token.name,
    detail: `${token.name}: ${powers} · ${days} ${days === 1 ? 'day' : 'days'}`,
  });
  return { writes: [{ addToken: token }, { audit: event }], result: { ok: true, value: token } };
}

export async function createToken(
  deps: TokenDeps,
  editor: Editor,
  request: TokenRequest,
  { secret, hash }: TokenSecret,
) {
  const name = tokenName(request.name);
  if (!name)
    return fail(400, 'invalid_request', `Name the token in 1 to ${tokenLimits.name} visible characters, not a secret.`);
  const days = request.days ?? tokenLimits.defaultDays;
  const now = deps.now();
  const token: NewToken = {
    id: deps.newId(),
    owner: ownerKey(editor),
    name,
    how: 'created',
    hint: secret.slice(-4),
    hash,
    // Read is always on; the order is fixed.
    permissions: tokenPermissions.filter((p) => p === 'read' || request.permissions?.includes(p)),
    createdAt: now.toISOString(),
    expiresAt: new Date(now.getTime() + days * 24 * 3_600_000).toISOString(),
    lastUsedAt: null,
    revokedAt: null,
  };
  const outcome = await deps.access.change(token.createdAt, (state) =>
    createPlan(deps, state, { editor, token, days }),
  );
  if (!outcome.ok) return outcome;
  const person = (await deps.access.users()).find((user) => user.actor === editor.actor)?.name ?? 'Owner';
  return { ok: true as const, value: { secret, token: view(token, person, token.owner) } };
}

/** Revokes a token of one's own, or, for the installation's Admins, anyone's but the Owner's. */
export function revokeToken(deps: TokenDeps, asked: Editor, id: string) {
  const at = deps.now().toISOString();
  return deps.access.change<Outcome<null>>(at, (state) => {
    const editor = editorNow(state, asked);
    const token = state.tokens.find((found) => found.id === id);
    const mine = token?.owner === ownerKey(editor);
    if (!token || (!mine && !runsInstallation(editor.standing)))
      return refused(fail(404, 'token_not_found', 'No such token; it may be revoked already.'));
    if (!mine && token.owner === null)
      return refused(fail(403, 'owner_token', "Only the Owner revokes the Owner's tokens."));
    const owner = state.users.find((user) =>
      token.owner === null ? user.role === 'owner' : user.actor === token.owner,
    );
    const event = auditOf(deps, editor, {
      kind: 'token',
      action: 'token_revoked',
      target: token.name,
      detail: mine ? token.name : `${token.name} · ${owner?.name ?? 'Owner'}`,
    });
    return {
      writes: [{ revokeTokens: { ids: [id], at } }, { audit: { ...event, owner: token.owner } }],
      result: { ok: true, value: null },
    };
  });
}
