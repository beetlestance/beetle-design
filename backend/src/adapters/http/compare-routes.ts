/* Revision comparison: the project's revision list, the comparison index of two revisions and the
   changed regions of two images. Session required (the caller registers these inside the
   browser scope). */
import type { FastifyInstance, FastifyReply } from 'fastify';
import { changedRegions, type RegionDeps } from '../../application/changed-regions.js';
import { compareRevisions, type CompareDeps } from '../../application/compare-revisions.js';
import { listRevisions, revisionPages } from '../../application/list-revisions.js';
import type { Outcome } from '../../domain/upload.js';
import type { ProjectStore } from '../../ports/project-store.js';
import { projectPathPattern, revisionIdPattern } from './params.js';

const error = (code: string, message: string) => ({ error: code, message });
const hex = /^[0-9a-f]{64}$/;
const revisionId = /^[0-9a-f]{32}$/;

type Query = Record<string, string | string[] | undefined>;
interface Request {
  Params: { project: string };
  Querystring: Query;
}

/** One query value; a repeated parameter is refused rather than guessed. */
const one = (query: Query, name: string): string | undefined =>
  typeof query[name] === 'string' ? query[name] : undefined;

const invalid = (reply: FastifyReply, message: string) => reply.code(400).send(error('invalid_request', message));

function send<T>(reply: FastifyReply, outcome: Outcome<T>) {
  if (!outcome.ok)
    return reply.code(outcome.failure.status).send(error(outcome.failure.error, outcome.failure.message));
  return reply.send(outcome.value);
}

function pageLimit(query: Query): number | undefined {
  if (query.limit === undefined) return revisionPages.limit;
  const text = one(query, 'limit') ?? '';
  const limit = /^[0-9]{1,4}$/.test(text) ? Number(text) : 0;
  return limit >= 1 && limit <= revisionPages.maxLimit ? limit : undefined;
}

export interface CompareRouteDeps {
  store: Pick<ProjectStore, 'project' | 'revisionPage'>;
  compare: CompareDeps;
  regions: RegionDeps;
}

export function compareRoutes(app: FastifyInstance, deps: CompareRouteDeps): void {
  app.get<Request>('/api/v1/projects/:project/revisions', async (request, reply) => {
    const { project } = request.params;
    const cursor = one(request.query, 'cursor');
    const limit = pageLimit(request.query);
    if (!projectPathPattern.test(project)) return invalid(reply, 'Need a project id.');
    if (limit === undefined)
      return invalid(reply, `The limit must be a whole number from 1 to ${revisionPages.maxLimit}.`);
    if (request.query.cursor !== undefined && !(cursor && revisionId.test(cursor)))
      return invalid(reply, 'The cursor must be a revision id from the previous page.');
    return send(reply, await listRevisions(deps.store, project, cursor, limit));
  });

  app.get<Request>('/api/v1/projects/:project/compare', async (request, reply) => {
    const { project } = request.params;
    const before = one(request.query, 'before') ?? '';
    const after = one(request.query, 'after') ?? '';
    const unchanged = request.query.unchanged === undefined ? '0' : one(request.query, 'unchanged');
    if (!projectPathPattern.test(project) || !revisionIdPattern.test(before) || !revisionIdPattern.test(after))
      return invalid(reply, 'Need a project id, and before and after revisions (each an id or latest).');
    if (unchanged !== '0' && unchanged !== '1') return invalid(reply, 'unchanged must be 0 or 1.');
    return send(reply, await compareRevisions(deps.compare, project, { before, after, unchanged: unchanged === '1' }));
  });

  app.get<Request>('/api/v1/projects/:project/compare/regions', async (request, reply) => {
    const { project } = request.params;
    const before = one(request.query, 'before') ?? '';
    const after = one(request.query, 'after') ?? '';
    if (!projectPathPattern.test(project) || !hex.test(before) || !hex.test(after))
      return invalid(reply, 'Need a project id, and before and after image SHA-256 values.');
    const outcome = await changedRegions(deps.regions, project, before, after);
    if (!outcome.ok && outcome.failure.status === 503) reply.header('Retry-After', '2');
    return send(reply, outcome);
  });
}
