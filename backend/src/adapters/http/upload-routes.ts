/* The upload protocol under /api/v1/uploads: start, send chunks, seal, poll. Push token required. */
import type { FastifyInstance, FastifyReply } from 'fastify';
import { checkUploadRequest } from '@beetle-design/contracts';
import { createUpload } from '../../application/create-upload.js';
import { receiveChunk } from '../../application/receive-chunk.js';
import { sealUpload, uploadStatus } from '../../application/seal-upload.js';
import type { UploadDeps } from '../../application/deps.js';
import { limits } from '../../domain/limits.js';
import type { Outcome } from '../../domain/upload.js';
import type { PushTokens } from '../../ports/push-tokens.js';

const error = (code: string, message: string) => ({ error: code, message });

function send<T>(reply: FastifyReply, outcome: Outcome<T>, status: number) {
  if (outcome.ok) return reply.code(status).send(outcome.value);
  const { error: code, message } = outcome.failure;
  return reply.code(outcome.failure.status).send(error(code, message));
}

export function uploadRoutes(app: FastifyInstance, deps: UploadDeps, tokens: PushTokens): void {
  app.register(async (scope) => {
    scope.addContentTypeParser(
      'application/octet-stream',
      { parseAs: 'buffer', bodyLimit: limits.chunkBytes },
      (_req, body, done) => done(null, body),
    );
    scope.addHook('onRequest', async (request, reply) => {
      const header = request.headers.authorization ?? '';
      const token = header.startsWith('Bearer ') ? header.slice(7) : '';
      if (!token)
        return reply.code(401).send(error('token_required', 'Send the push token as "Authorization: Bearer <token>".'));
      if (!tokens.valid(token))
        return reply
          .code(401)
          .send(error('token_invalid', 'That push token is not valid here; create one with setup token.'));
      return undefined;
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

    scope.post<{ Params: { upload: string } }>('/api/v1/uploads/:upload/seal', async (request, reply) => {
      if (!/^[0-9a-f]{32}$/.test(request.params.upload))
        return reply.code(400).send(error('invalid_request', 'Need an upload id.'));
      return send(reply, await sealUpload(deps, request.params.upload), 202);
    });

    scope.get<{ Params: { upload: string } }>('/api/v1/uploads/:upload', async (request, reply) => {
      if (!/^[0-9a-f]{32}$/.test(request.params.upload))
        return reply.code(400).send(error('invalid_request', 'Need an upload id.'));
      return send(reply, uploadStatus(deps, request.params.upload), 200);
    });
  });
}
