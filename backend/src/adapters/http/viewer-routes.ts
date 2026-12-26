/* Read routes for the viewer: one revision, and image blobs by hash. Session required (the
   caller registers these inside the browser scope). A blob is served only when a project the
   caller sees names it. */
import { createHash } from 'node:crypto';
import { Readable } from 'node:stream';
import type { FastifyInstance, FastifyRequest } from 'fastify';
import { roleOn, type Standing } from '../../domain/access.js';
import { revisionPreview } from '../../application/revision-preview.js';
import { openRevision } from '../../application/open-revision.js';
import type { BlobStore } from '../../ports/blob-store.js';
import type { ProjectStore } from '../../ports/project-store.js';
import { holds } from './holds.js';
import { projectPathPattern, revisionIdPattern } from './params.js';

const error = (code: string, message: string) => ({ error: code, message });
const hex = /^[0-9a-f]{64}$/;

/** Enough of a file to know its type. */
const HEAD_BYTES = 12;

/** The media type from the first bytes; only PNG screenshots and WebP thumbnails are served. */
function mediaType(head: Uint8Array): string | undefined {
  const ascii = (from: number, to: number) => String.fromCharCode(...head.subarray(from, to));
  if (head[0] === 0x89 && ascii(1, 4) === 'PNG') return 'image/png';
  if (ascii(0, 4) === 'RIFF' && ascii(8, 12) === 'WEBP') return 'image/webp';
  return undefined;
}

/** The picture's type and all its bytes; undefined, and nothing left open, when it is no picture. */
async function typed(bytes: AsyncIterable<Uint8Array>) {
  const rest = bytes[Symbol.asyncIterator]();
  let start = Buffer.alloc(0);
  for (let next = await rest.next(); !next.done; next = await rest.next()) {
    start = Buffer.concat([start, next.value]);
    if (start.length >= HEAD_BYTES) break;
  }
  const type = mediaType(start);
  if (!type) {
    await rest.return?.();
    return undefined;
  }
  async function* whole() {
    yield start;
    yield* { [Symbol.asyncIterator]: () => rest };
  }
  // Closed with the answer, even one given up before the file was read to its end.
  const body = Readable.from(whole()).once('close', () => void rest.return?.());
  return { type, body };
}

/** One revision, or 304 to one who holds it as it still is. `latest` moves and pictures are
    cleared, so the browser asks before every use; the tag is the answer's own hash, so it changes
    whenever any of the answer does. */
function revisionRoute(app: FastifyInstance, store: ProjectStore, blobs: BlobStore): void {
  app.get<{ Params: { project: string; revision: string } }>(
    '/api/v1/projects/:project/revisions/:revision',
    async (request, reply) => {
      const { project, revision } = request.params;
      if (!projectPathPattern.test(project) || !revisionIdPattern.test(revision))
        return reply.code(400).send(error('invalid_request', 'Need a project id and a revision id or latest.'));
      const opened = await openRevision(store, blobs, project, revision);
      if (!opened.ok)
        return reply.code(opened.failure.status).send(error(opened.failure.error, opened.failure.message));
      const body = JSON.stringify(opened.value);
      const tag = `"${createHash('sha256').update(body).digest('base64url')}"`;
      reply.header('Cache-Control', 'private, no-cache').header('ETag', tag);
      if (holds(request.headers['if-none-match'], tag)) return reply.code(304).send();
      return reply.header('Content-Type', 'application/json; charset=utf-8').send(body);
    },
  );
}

export function viewerRoutes(
  app: FastifyInstance,
  store: ProjectStore,
  blobs: BlobStore,
  standingOf: (request: FastifyRequest) => Standing,
): void {
  for (const kind of ['preview', 'thumbnail']) {
    app.get<{ Params: { project: string; revision: string }; Querystring: { skin?: string } }>(
      `/api/v1/projects/:project/revisions/:revision/${kind}`,
      async (request, reply) => {
        const { project, revision } = request.params;
        if (!projectPathPattern.test(project) || !revisionIdPattern.test(revision))
          return reply.code(400).send(error('invalid_request', 'Need a project id and a revision id or latest.'));
        const { skin } = request.query;
        if (skin !== undefined && !['dark', 'light'].includes(skin))
          return reply.code(400).send(error('invalid_request', 'Unknown theme.'));
        const opened = await openRevision(store, blobs, project, revision);
        if (!opened.ok)
          return reply.code(opened.failure.status).send(error(opened.failure.error, opened.failure.message));
        const preview = revisionPreview(opened.value);
        if (!preview)
          return reply.code(500).send(error('invalid_manifest', 'The revision manifest could not be read.'));
        if (kind === 'preview') return reply.send(preview);
        const tile = preview.tiles.find((t) => t.skin === skin) ?? preview.tiles[0];
        if (!tile) return reply.code(404).send(error('not_found', 'No thumbnail available.'));
        return reply.redirect(`/api/v1/blobs/${tile.sha256}`);
      },
    );
  }
  revisionRoute(app, store, blobs);

  app.get<{ Params: { sha256: string } }>('/api/v1/blobs/:sha256', async (request, reply) => {
    const { sha256 } = request.params;
    if (!hex.test(sha256)) return reply.code(400).send(error('invalid_request', 'Need a SHA-256.'));
    const standing = standingOf(request);
    const visible = (await store.blobProjects(sha256)).some((project) => roleOn(standing, project) !== null);
    if (!visible) return reply.code(404).send(error('not_found', 'No such image.'));
    const tag = `"${sha256}"`;
    // Content-addressed, so the bytes behind a hash never change; private because it needs a session.
    // Said on a 304 too, or the answer's `no-store` would replace what the browser kept.
    const kept = () => reply.header('Cache-Control', 'private, max-age=31536000, immutable').header('ETag', tag);
    if (request.headers['if-none-match'] === tag) return kept().code(304).send();
    const { size, bytes } = await blobs.open(sha256);
    const picture = await typed(bytes);
    if (!picture) return reply.code(404).send(error('not_found', 'No such image.'));
    kept()
      .header('Content-Type', picture.type)
      .header('Content-Length', String(size))
      .header('X-Content-Type-Options', 'nosniff')
      .header('Content-Security-Policy', "default-src 'none'; sandbox")
      .header('Content-Disposition', 'inline');
    return reply.send(picture.body);
  });
}
