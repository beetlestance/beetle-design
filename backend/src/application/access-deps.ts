/* What the access changes share: who is changing, the audit row each change writes, and how a set
   of grants reads in it. */
import { everyProject, type Grant, type ProjectRole, type Standing } from '../domain/access.js';
import type { AuditAction, AuditEvent, AuditKind } from '../domain/audit.js';
import type { AccessState } from '../domain/access.js';
import type { AccessStore, Write } from '../ports/access.js';

export interface AccessDeps {
  access: AccessStore;
  /** Every project's id and name. */
  projects: () => Promise<{ id: string; name: string }[]>;
  now: () => Date;
  newId: () => string;
}

/** Who makes a change, from where. */
export interface Editor {
  actor: string;
  standing: Standing;
  address: string | null;
}

export type Names = ReadonlyMap<string, string>;

export const namesOf = (projects: readonly { id: string; name: string }[]): Names =>
  new Map(projects.map((project) => [project.id, project.name]));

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

const roleWord: Record<ProjectRole, string> = { admin: 'Admin', reviewer: 'Reviewer', viewer: 'Viewer' };

/** "Viewer on every project · Billing portal: Reviewer", or "No project". */
export function describeGrants(grants: readonly Omit<Grant, 'holder'>[], names: Names): string {
  const parts = grants
    .flatMap(({ project, role }) => (role === 'none' ? [] : [{ project, role }]))
    .sort((a, b) => a.project.localeCompare(b.project))
    .map(({ project, role }) =>
      project === everyProject
        ? `${roleWord[role]} on every project`
        : `${names.get(project) ?? project}: ${roleWord[role]}`,
    );
  return parts.join(' · ') || 'No project';
}

export const browsers = (n: number) => `${n} ${n === 1 ? 'browser' : 'browsers'}`;

interface Revocation {
  state: AccessState;
  editor: Editor;
  /** Whose tokens go: people who lose their access. */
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
    const whose = name === undefined || name === label ? '' : `${name}, `;
    const detail = `${label}: ${whose}${ids.length} ${ids.length === 1 ? 'token' : 'tokens'} revoked`;
    const audit = auditOf(deps, editor, { kind: 'token', action: 'token_revoked', target: label, detail });
    return [{ revokeTokens: { ids, at: deps.now().toISOString() } }, { audit: { ...audit, owner } }] satisfies Write[];
  });
}
