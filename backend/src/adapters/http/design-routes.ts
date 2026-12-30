/* Reading a design (D2): its versions, and every file of one version. Session or token required (the
   caller registers these inside the browser scope); Viewers read too. */
import { checkDesignPreviewRequest, type DesignPreviewRequest } from '@beetle-design/contracts';
import { renderPreview } from '../../application/render-preview.js';
import { createHash } from 'node:crypto';
import type { FastifyInstance } from 'fastify';
import { missingFiles } from '../../application/missing-files.js';
import { readDesign } from '../../application/design.js';
import { readFiles, readManifest, type WorkspaceDeps } from '../../application/direction-files.js';
import { peopleOf, type Directory } from '../../domain/people.js';
import { directionRefusal, placeOf } from './design-http.js';
import { holds } from './holds.js';
import { projectPathPattern } from './params.js';

const error = (code: string, message: string) => ({ error: code, message });
const design = '/api/v1/projects/:project/design';

/** The accounts, tokens and service accounts that made these versions, as `people` names them. */
const authors = (versions: readonly { by: string }[]) =>
  versions
    .map((v) => v.by)
    .filter((by) => /^(user:[0-9a-f]{16}|token:[a-z0-9-]{1,40}|service:[a-z0-9-]{1,40})$/.test(by));

const versionId = /^[0-9a-f]{32}$/;

/** What an answer of a version's files is made of: the version, whose name can change, and the one
    whose files are left out. */
const filesTag = (version: object, since: unknown) =>
  `"${createHash('sha256')
    .update(JSON.stringify([version, since ?? null]))
    .digest('hex')
    .slice(0, 32)}"`;

export function designRoutes(
  app: FastifyInstance,
  deps: WorkspaceDeps,
  directory: (actors: Iterable<string>) => Promise<Directory>,
): void {
  app.get<{ Params: { project: string; version: string } }>(
    `${design}/versions/:version/preview`,
    async (request, reply) => {
      reply.header('Cache-Control', 'private, no-store');
      const query = checkDesignPreviewRequest(request.query);
      const { project, version } = request.params;
      if (!query.ok || !projectPathPattern.test(project) || directionRefusal(request) || !validPreview(query.value))
        return reply.code(400).send(error('invalid_request', 'Invalid preview location.'));
      const stop = new AbortController();
      reply.raw.once('close', () => stop.abort());
      try {
        const result = await renderPreview(deps, { ...placeOf(request), version, query: query.value }, stop.signal);
        if (!result.ok)
          return reply.code(result.failure.status).send(error(result.failure.error, result.failure.message));
        if (result.marks) reply.header('X-Preview-Marks', JSON.stringify(result.marks));
        // A version never changes, so neither does its picture: a browser keeps it and asks once.
        if (versionId.test(version)) reply.header('Cache-Control', 'private, max-age=604800, immutable');
        return reply.type(result.value.type).send(result.value.picture);
      } catch {
        return reply.code(503).send(error('preview_unavailable', 'Preview unavailable.'));
      }
    },
  );

  app.get<{ Params: { project: string } }>(design, async (request, reply) => {
    if (!projectPathPattern.test(request.params.project))
      return reply.code(400).send(error('invalid_request', 'Need a project id.'));
    const refused = directionRefusal(request);
    if (refused) return reply.code(400).send(refused);
    const read = await readDesign(deps, request.params.project);
    if (!read.ok) return reply.code(read.failure.status).send(error(read.failure.error, read.failure.message));
    const actors = authors([read.value.head, ...read.value.versions]);
    return { ...read.value, people: peopleOf(actors, await directory(actors)) };
  });

  app.get<{ Params: { project: string; version: string } }>(
    `${design}/versions/:version/files`,
    async (request, reply) => {
      if (!projectPathPattern.test(request.params.project))
        return reply.code(400).send(error('invalid_request', 'Need a project id.'));
      const refused = directionRefusal(request);
      if (refused) return reply.code(400).send(refused);
      const place = placeOf(request);
      const { since } = request.query as { since?: unknown };
      const manifest = await readManifest(deps, place, request.params.version);
      if (!manifest.ok)
        return reply.code(manifest.failure.status).send(error(manifest.failure.error, manifest.failure.message));
      // A browser keeps the files and asks each time whether it still may read them, which a 304 says.
      const tag = filesTag(manifest.value.version, since);
      const kept = () => reply.header('Cache-Control', 'private, no-cache').header('ETag', tag);
      if (holds(request.headers['if-none-match'], tag)) return kept().code(304).send();
      if (since !== undefined && place.direction === undefined) {
        const result = await missingFiles(deps, place.project, request.params.version, since);
        if (!result.ok)
          return reply.code(result.failure.status).send(error(result.failure.error, result.failure.message));
        kept();
        return result.value;
      }
      const read = await readFiles(deps, place, request.params.version);
      if (!read.ok) return reply.code(read.failure.status).send(error(read.failure.error, read.failure.message));
      kept();
      return read.value;
    },
  );
}

function validPreview(q: DesignPreviewRequest) {
  const page = [q.screen, q.profile, q.viewport, q.state];
  if (!page.some(Boolean)) return !q.file && !q.element && !q.row;
  return page.every(Boolean) && (q.file ? !!q.element : !q.element && !q.row);
}
