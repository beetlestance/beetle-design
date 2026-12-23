/* Reading the audit list (decision 022, stage 3): the Owner and Admins see every row; anyone else
   only their own sign-ins and token use. Rows past the retention are never read and are purged daily. */
import type { AuditEvent, AuditKind, AuditQuery } from '../domain/audit.js';
import { directoryOf, personOf, tokenIdsIn } from '../domain/people.js';
import type { AccessStore } from '../ports/access.js';
import type { TokenStore } from '../ports/tokens.js';

export interface AuditDeps {
  access: AccessStore;
  tokens: TokenStore;
  now: () => Date;
  /** `BEETLE_DESIGN_AUDIT_DAYS`. */
  auditDays: number;
}

export interface AuditRequest {
  actor?: string;
  kind?: AuditKind;
  project?: string;
  /** The window, never longer than the retention. */
  days: number;
  /** `at,id` of the last row already read. */
  cursor?: string;
}

const pageSize = 100;
const dayMs = 24 * 3_600_000;

export const auditCutoff = (now: Date, days: number) => new Date(now.getTime() - days * dayMs).toISOString();

function queryOf(deps: AuditDeps, request: AuditRequest, own: string | undefined): AuditQuery {
  const { days, cursor, ...filters } = request;
  const [at, id] = cursor?.split(',') ?? [];
  return {
    ...filters,
    since: auditCutoff(deps.now(), Math.min(days, deps.auditDays)),
    ...(own === undefined ? {} : { own }),
    ...(at && id ? { before: { at, id } } : {}),
    limit: pageSize + 1,
  };
}

/** An event as shown: without the key that only counts repeats or the owner it is filtered by.
    Someone else's address is not shown to a person reading their own rows. */
function row(found: AuditEvent, who: string, own: string | undefined) {
  const { repeatKey, owner, ...event } = found;
  void repeatKey;
  const another = own !== undefined && owner === own && event.actor !== own;
  return { ...event, ...(another ? { address: null } : {}), who };
}

export async function listAudit(deps: AuditDeps, request: AuditRequest, own: string | undefined) {
  const query = queryOf(deps, request, own);
  const found = await deps.access.audit(query);
  const events = found.slice(0, pageSize);
  const actors = await deps.access.auditActors(query.since, own);
  const named = await deps.tokens.named(tokenIdsIn([...actors, ...events.map((event) => event.actor)]));
  const directory = directoryOf(await deps.access.users(), named);
  const nameOf = (actor: string) => personOf(actor, directory).name;
  const whoOf = ({ actor, kind }: AuditEvent) => {
    if (actor !== null) return nameOf(actor);
    return kind === 'token' ? 'Unknown token' : 'Unknown person';
  };
  const last = events.at(-1);
  return {
    days: deps.auditDays,
    events: events.map((event) => row(event, whoOf(event), own)),
    next: found.length > pageSize && last ? `${last.at},${last.id}` : null,
    actors: actors.map((id) => ({ id, name: nameOf(id) })),
  };
}
