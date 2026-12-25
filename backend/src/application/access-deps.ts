/* What the access changes share: who is changing, the audit row each change writes, how roles read
   in it, and revoking the tokens of someone left with no access. */
import {
  hasAccess,
  standingOf,
  type AccessState,
  type ProjectRef,
  type ProjectRole,
  type Standing,
  type User,
} from '../domain/access.js';
import type { AuditAction, AuditEvent, AuditKind } from '../domain/audit.js';
import type { AccessStore, Write } from '../ports/access.js';

export interface AccessDeps {
  access: AccessStore;
  /** Every project with its organisation. */
  projects: () => Promise<ProjectRef[]>;
  now: () => Date;
  newId: () => string;
}

/** Who makes a change, from where. */
export interface Editor {
  actor: string;
  standing: Standing;
  address: string | null;
}

interface EventFields {
  action: AuditAction;
  target?: string | null | undefined;
  project?: string | null | undefined;
  detail?: string | null | undefined;
  kind?: AuditKind;
}

/** One audit row by an editor; an access change unless it says otherwise. */
export function auditOf(deps: Pick<AccessDeps, 'now' | 'newId'>, editor: Editor, fields: EventFields): AuditEvent {
  return {
    id: deps.newId(),
    at: deps.now().toISOString(),
    kind: fields.kind ?? 'access',
    action: fields.action,
    actor: editor.actor,
    target: fields.target ?? null,
    project: fields.project ?? null,
    address: editor.address,
    outcome: 'ok',
    detail: fields.detail ?? null,
    repeatKey: null,
    count: 1,
  };
}

export const roleWord: Record<ProjectRole, string> = { admin: 'Admin', reviewer: 'Reviewer', viewer: 'Viewer' };

export const labelOf = (user: Pick<User, 'name' | 'email'>): string => user.name ?? user.email ?? 'Member';

export const browsers = (n: number) => `${n} ${n === 1 ? 'browser' : 'browsers'}`;

interface Revocation {
  state: AccessState;
  editor: Editor;
  /** Whose tokens go. */
  owners: readonly string[];
  /** Who the audit row names. */
  label: string;
}

/** Revokes these people's tokens, with one audit row for each person who had any: each sees
    their own. */
export function revocation(deps: Pick<AccessDeps, 'now' | 'newId'>, { state, editor, owners, label }: Revocation) {
  return owners.flatMap((owner) => {
    const ids = state.tokens.filter((token) => token.owner === owner).map((token) => token.id);
    if (ids.length === 0) return [];
    const name = state.users.find((user) => user.actor === owner)?.name;
    const whose = !name || name === label ? '' : `${name}, `;
    const detail = `${label}: ${whose}${ids.length} ${ids.length === 1 ? 'token' : 'tokens'} revoked`;
    const audit = auditOf(deps, editor, { kind: 'token', action: 'token_revoked', target: label, detail });
    return [{ revokeTokens: { ids, at: deps.now().toISOString() } }, { audit: { ...audit, owner } }] satisfies Write[];
  });
}

/** Revokes the tokens of everyone who holds something in `state` and nothing in `after`: a token
    does not come back to life when access is given again. */
export function revocationOfLost(
  deps: Pick<AccessDeps, 'now' | 'newId'>,
  { state, after, editor, label }: { state: AccessState; after: AccessState; editor: Editor; label: string },
) {
  const holds = (at: AccessState, actor: string) => {
    const user = at.users.find((found) => found.actor === actor);
    const standing = user && standingOf(at, user);
    return standing !== undefined && hasAccess(standing);
  };
  const owners = state.users.map((user) => user.actor).filter((id) => holds(state, id) && !holds(after, id));
  return revocation(deps, { state, editor, owners, label });
}
