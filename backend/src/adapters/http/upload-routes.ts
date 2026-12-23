/* The upload protocol under /api/v1/uploads: start, send chunks or batches of small files, seal, poll. Two credentials on
   the same routes (decision 017): the push token, or a browser session with CSRF on writes. */
import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import { checkUploadRequest } from '@beetle-design/contracts';
import { createUpload } from '../../application/create-upload.js';
import { receiveBatch } from '../../application/receive-batch.js';
import { receiveChunk } from '../../application/receive-chunk.js';
import { sealUpload, uploadStatus } from '../../application/seal-upload.js';
import type { UploadDeps } from '../../application/deps.js';
import { limits } from '../../domain/limits.js';
import type { Outcome } from '../../domain/upload.js';
import type { PushTokens } from '../../ports/push-tokens.js';
import { pushTokenGuard } from './push-token-guard.js';
import { allowUpload, type UploadSession } from './upload-access.js';

const error = (code: string, message: string) => ({ error: code, message });

/** A request with a session cookie and no Authorization header is the browser's **Upload a
    bundle**; anything else is a client of the push token, as before, so a missing token still
    answers `token_required`. A request that sends Authorization never falls back to the cookie. */
const fromBrowser = (request: FastifyRequest) =>
  request.headers.authorization === undefined && request.headers.cookie !== undefined;

function send<T>(reply: FastifyReply, outcome: Outcome<T>, status: number) {
  if (outcome.ok) return reply.code(status).send(outcome.value);
  const { error: code, message } = outcome.failure;
  return reply.code(outcome.failure.status).send(error(code, message));
}

/** The upload routes' credentials: the push token, or a browser session with CSRF on writes. */
export function uploadCredentials(tokens: PushTokens, session: UploadSession['guard']) {
  const token = pushTokenGuard(tokens);
  return async (request: FastifyRequest, reply: FastifyReply) =>
    fromBrowser(request) ? session(request, reply) : token(request, reply);
}

export function uploadRoutes(app: FastifyInstance, deps: UploadDeps, tokens: PushTokens, session: UploadSession): void {
  const credentials = uploadCredentials(tokens, session.guard);
  app.register(async (scope) => {
    scope.addContentTypeParser(
      'application/octet-stream',
      { parseAs: 'buffer', bodyLimit: limits.chunkBytes },
      (_req, body, done) => done(null, body),
    );
    scope.addHook('onRequest', credentials);
    // A browser session uploads only where its role allows; the request names the project.
    scope.addHook('preHandler', async (request, reply) => {
      if (!fromBrowser(request)) return undefined;
      const { upload } = request.params as { upload?: string };
      if (upload === undefined) {
        const body = request.body as { project?: unknown } | null;
        const project = typeof body?.project === 'string' ? body.project : null;
        return allowUpload(session, request, reply, { project });
      }
      const stored = /^[0-9a-f]{32}$/.test(upload) ? await deps.uploads.get(upload) : undefined;
      return allowUpload(session, request, reply, { project: stored?.project ?? null, upload: true });
    });

    scope.post('/api/v1/uploads', { bodyLimit: 9 * 1024 * 1024 }, async (request, reply) => {
      const body = checkUploadRequest(request.body);
      if (!body.ok) return reply.code(400).send(error('invalid_request', body.errors.slice(0, 5).join('; ')));
      return send(reply, await createUpload(deps, body.value), 201);
    });

    scope.put<{ Params: { upload: string; sha256: string }; Querystring: { offset?: string } }>(
      '/api/v1/uploads/:upload/blobs/:sha256',
      async (request, reply) => {
        const { upload, sha256 } = request.params;
        const offset = Number(request.query.offset ?? 'NaN');
        if (
          !/^[0-9a-f]{32}$/.test(upload) ||
          !/^[0-9a-f]{64}$/.test(sha256) ||
          !Number.isSafeInteger(offset) ||
          offset < 0
        )
          return reply.code(400).send(error('invalid_request', 'Need an upload id, a SHA-256 and ?offset=<bytes>.'));
        if (!Buffer.isBuffer(request.body))
          return reply.code(415).send(error('invalid_request', 'Send the chunk as application/octet-stream.'));
        return send(reply, await receiveChunk(deps, { uploadId: upload, sha256, offset, bytes: request.body }), 200);
      },
    );

    scope.post<{ Params: { upload: string } }>('/api/v1/uploads/:upload/batch', async (request, reply) => {
      if (!/^[0-9a-f]{32}$/.test(request.params.upload))
        return reply.code(400).send(error('invalid_request', 'Need an upload id.'));
      if (!Buffer.isBuffer(request.body))
        return reply.code(415).send(error('invalid_request', 'Send the batch as application/octet-stream.'));
      return send(reply, await receiveBatch(deps, request.params.upload, request.body), 200);
    });

    scope.post<{ Params: { upload: string } }>('/api/v1/uploads/:upload/seal', async (request, reply) => {
      if (!/^[0-9a-f]{32}$/.test(request.params.upload))
        return reply.code(400).send(error('invalid_request', 'Need an upload id.'));
      return send(reply, await sealUpload(deps, request.params.upload), 202);
    });

    scope.get<{ Params: { upload: string } }>('/api/v1/uploads/:upload', async (request, reply) => {
      if (!/^[0-9a-f]{32}$/.test(request.params.upload))
        return reply.code(400).send(error('invalid_request', 'Need an upload id.'));
      return send(reply, await uploadStatus(deps, request.params.upload), 200);
    });
  });
}
