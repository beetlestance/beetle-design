import Fastify, { type FastifyInstance } from 'fastify';
import type { ProjectStore } from '../../ports/project-store.js';
import { listProjects } from '../../application/list-projects.js';
import type { UploadDeps } from '../../application/deps.js';
import type { PushTokens } from '../../ports/push-tokens.js';
import { uploadRoutes } from './upload-routes.js';

export interface ServerOptions {
  store: ProjectStore;
  version: string;
  schema: number;
  /** Exact `Host` values accepted: the public origin's host and the internal listen address. */
  allowedHosts: readonly string[];
  uploads: UploadDeps;
  tokens: PushTokens;
}

const error = (code: string, message: string) => ({ error: code, message });

/** The HTTP API under /api/v1. Every response is JSON and `no-store`. */
export function buildServer(options: ServerOptions): FastifyInstance {
  const app = Fastify({ logger: false, bodyLimit: 1024 * 1024 });
  const hosts = new Set(options.allowedHosts);

  // An exact Host check blocks DNS rebinding: a page on another name cannot read this API.
  app.addHook('onRequest', async (request, reply) => {
    reply.header('Cache-Control', 'no-store');
    if (!hosts.has(request.headers.host ?? '')) {
      return reply.code(403).send(error('host_not_allowed', 'This installation does not answer to that host name.'));
    }
    return undefined;
  });

  app.get('/api/v1/health', async () => ({ status: 'ok' as const, version: options.version, schema: options.schema }));
  app.get('/api/v1/projects', async () => listProjects(options.store));
  uploadRoutes(app, options.uploads, options.tokens);

  app.setNotFoundHandler(async (_request, reply) => reply.code(404).send(error('not_found', 'No such API operation.')));
  app.setErrorHandler(async (failure: { statusCode?: number; message?: string }, request, reply) => {
    const status = failure.statusCode ?? 500;
    // Fastify's own refusals (body too large, bad JSON, wrong media type) are the client's to fix.
    if (status >= 400 && status < 500) {
      const code = status === 413 ? 'body_too_large' : status === 415 ? 'unsupported_media_type' : 'invalid_request';
      return reply.code(status).send(error(code, failure.message ?? 'The request was refused.'));
    }
    console.error(`${request.method} ${request.url} failed:`, failure);
    return reply.code(500).send(error('internal_error', 'The request failed inside the backend; see its log.'));
  });
  return app;
}
