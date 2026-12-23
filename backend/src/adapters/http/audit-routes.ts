/* The audit list (decision 022, stage 3). Behind the session guard: the Owner and Admins see every
   row, anyone else their own sign-ins and token use. */
import type { FastifyInstance, FastifyRequest } from 'fastify';
import { listAudit, type AuditDeps, type AuditRequest } from '../../application/audit-list.js';
import { runsInstallation } from '../../domain/access.js';
import type { Caller } from './session/index.js';

const error = (code: string, message: string) => ({ error: code, message });
const windows = ['1', '7', '180'];
const kinds = new Set(['sign-in', 'access', 'token']);
const actorPattern = /^(local|user:[0-9a-f]{16}|token:[A-Za-z0-9._-]{1,64}|service:[A-Za-z0-9._-]{1,64})$/;
const cursorPattern = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z,[A-Za-z0-9_-]{1,64}$/;
const projectPattern = /^_?[A-Za-z0-9][A-Za-z0-9._:-]{0,199}$/;

const rules: Record<string, (value: string) => boolean> = {
  actor: (v) => actorPattern.test(v),
  kind: (v) => kinds.has(v),
  project: (v) => projectPattern.test(v),
  cursor: (v) => cursorPattern.test(v),
};

/** The query, or undefined when a parameter is unknown, repeated or malformed. */
function readQuery(query: Record<string, unknown>, retention: number): AuditRequest | undefined {
  // The fixed windows, and the whole retention whatever it is set to.
  const window = (v: string) => windows.includes(v) || v === String(retention);
  const allowed: Record<string, (value: string) => boolean> = { ...rules, days: window };
  for (const [name, value] of Object.entries(query))
    if (typeof value !== 'string' || !allowed[name]?.(value)) return undefined;
  const { days = '7', ...filters } = query as Record<string, string>;
  return { ...(filters as Omit<AuditRequest, 'days'>), days: Number(days) };
}

export function auditRoutes(app: FastifyInstance, deps: AuditDeps, callerOf: (request: FastifyRequest) => Caller) {
  app.get('/api/v1/audit', async (request, reply) => {
    const query = readQuery((request.query ?? {}) as Record<string, unknown>, deps.auditDays);
    if (!query)
      return reply
        .code(400)
        .send(
          error(
            'invalid_request',
            'Filter by actor, kind, project and days (1, 7, 180 or the retention), with a cursor.',
          ),
        );
    const caller = callerOf(request);
    return listAudit(deps, query, runsInstallation(caller.standing) ? undefined : caller.actor);
  });
}
