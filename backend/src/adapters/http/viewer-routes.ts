/* Read routes for the viewer: one revision, and image blobs by hash. Session required (the
   caller registers these inside the browser scope). A blob is served only when a project the
   caller sees names it. */
import { Readable } from 'node:stream';
import type { FastifyInstance, FastifyRequest } from 'fastify';
import { roleOn, type Standing } from '../../domain/access.js';
import { openRevision } from '../../application/open-revision.js';
import type { BlobStore } from '../../ports/blob-store.js';
import type { ProjectStore } from '../../ports/project-store.js';
import { projectPathPattern, revisionIdPattern } from './params.js';

const error = (code: string, message: string) => ({ error: code, message });
const hex = /^[0-9a-f]{64}$/;

/** The media type from the first bytes; only PNG screenshots and WebP thumbnails are served. */
function mediaType(head: Uint8Array): string | undefined {
  const ascii = (from: number, to: number) => String.fromCharCode(...head.subarray(from, to));
  if (head[0] === 0x89 && ascii(1, 4) === 'PNG') return 'image/png';
  if (ascii(0, 4) === 'RIFF' && ascii(8, 12) === 'WEBP') return 'image/webp';
  return undefined;
}

export function viewerRoutes(
  app: FastifyInstance,
  store: ProjectStore,
  blobs: BlobStore,
  standingOf: (request: FastifyRequest) => Standing,
): void {
  app.get<{ Params: { project: string; revision: string } }>(
    '/api/v1/projects/:project/revisions/:revision',
    async (request, reply) => {
      const { project, revision } = request.params;
      if (!projectPathPattern.test(project) || !revisionIdPattern.test(revision))
        return reply.code(400).send(error('invalid_request', 'Need a project id and a revision id or latest.'));
      const opened = await openRevision(store, blobs, project, revision);
      if (!opened.ok)
        return reply.code(opened.failure.status).send(error(opened.failure.error, opened.failure.message));
      return reply.send(opened.value);
    },
  );

  app.get<{ Params: { sha256: string } }>('/api/v1/blobs/:sha256', async (request, reply) => {
    const { sha256 } = request.params;
    if (!hex.test(sha256)) return reply.code(400).send(error('invalid_request', 'Need a SHA-256.'));
    const standing = standingOf(request);
    const visible = (await store.blobProjects(sha256)).some((project) => roleOn(standing, project) !== null);
    const type = visible ? mediaType(await blobs.head(sha256, 12)) : undefined;
    if (!type) return reply.code(404).send(error('not_found', 'No such image.'));
    // Content-addressed, so the bytes behind a hash never change; private because it needs a session.
    reply
      .header('Cache-Control', 'private, max-age=31536000, immutable')
      .header('ETag', `"${sha256}"`)
      .header('Content-Type', type)
      .header('Content-Length', String(await blobs.size(sha256)))
      .header('X-Content-Type-Options', 'nosniff')
      .header('Content-Security-Policy', "default-src 'none'; sandbox")
      .header('Content-Disposition', 'inline');
    if (request.headers['if-none-match'] === `"${sha256}"`) return reply.code(304).send();
    return reply.send(Readable.from(blobs.stream(sha256)));
  });
}
