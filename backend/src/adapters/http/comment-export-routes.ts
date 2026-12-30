/* Comment export (decision 021): the comments a reviewer may export, and the Markdown report of a
   selection. Session required; the report is a POST, so it also needs CSRF and the exact Origin
   (the caller registers these inside the browser scope). Neither changes the review. */
import type { FastifyInstance, FastifyReply } from 'fastify';
import { checkCommentExportRequest } from '@beetle-design/contracts';
import { listExport, previewExport, type ExportDeps, type ExportOf } from '../../application/comment-export.js';
import type { Outcome } from '../../domain/upload.js';
import { versionPattern } from './design-http.js';
import { directionPattern, projectPathPattern, revisionIdPattern } from './params.js';

const path = '/api/v1/projects/:project/comment-export';
const error = (code: string, message: string) => ({ error: code, message });
const invalid = (reply: FastifyReply, message: string) => reply.code(400).send(error('invalid_request', message));

const asked = { revision: revisionIdPattern, version: versionPattern, direction: directionPattern } as const;

/** The query's side of the project; undefined when a value is not one, or it names both sides. */
function sideOf(query: Request['Querystring']): ExportOf | undefined {
  const given = Object.entries(asked).flatMap(([name, pattern]) => {
    const value = query[name];
    if (value === undefined) return [];
    return [[name, typeof value === 'string' && pattern.test(value) ? value : null] as const];
  });
  if (given.some(([, value]) => value === null)) return undefined;
  const of = Object.fromEntries(given) as ExportOf;
  return of.revision !== undefined && (of.version ?? of.direction) !== undefined ? undefined : of;
}

interface Request {
  Params: { project: string };
  Querystring: Record<string, string | string[] | undefined>;
}

function send<T>(reply: FastifyReply, outcome: Outcome<T>) {
  if (!outcome.ok)
    return reply.code(outcome.failure.status).send(error(outcome.failure.error, outcome.failure.message));
  return reply.send(outcome.value);
}

export function commentExportRoutes(app: FastifyInstance, deps: ExportDeps): void {
  app.get<Request>(path, async (request, reply) => {
    const { project } = request.params;
    const of = sideOf(request.query);
    if (!projectPathPattern.test(project) || !of)
      return invalid(
        reply,
        'Need a project id, and either one revision (an id or latest) or a design version (an id or head) and direction.',
      );
    return send(reply, await listExport(deps, project, of));
  });

  app.post<Request>(path, async (request, reply) => {
    const { project } = request.params;
    if (!projectPathPattern.test(project)) return invalid(reply, 'Need a project id.');
    const body = checkCommentExportRequest(request.body);
    if (!body.ok)
      return invalid(
        reply,
        `Send 1 to 1000 different comment ids, with a revision, or a design version and direction: ${body.errors.slice(0, 3).join('; ')}`.slice(
          0,
          1000,
        ),
      );
    return send(reply, await previewExport(deps, project, body.value));
  });
}
