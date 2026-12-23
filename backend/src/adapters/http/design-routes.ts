/* Reading a design (D2): its versions, and every file of one version. Session required (the
   caller registers these inside the browser scope); Viewers read too. */
import type { FastifyInstance } from 'fastify';
import { readDesign, readDesignFiles, type DesignDeps } from '../../application/design.js';
import { projectPathPattern } from './params.js';

const error = (code: string, message: string) => ({ error: code, message });
const design = '/api/v1/projects/:project/design';

export function designRoutes(app: FastifyInstance, deps: DesignDeps): void {
  app.get<{ Params: { project: string } }>(design, async (request, reply) => {
    if (!projectPathPattern.test(request.params.project))
      return reply.code(400).send(error('invalid_request', 'Need a project id.'));
    const read = await readDesign(deps, request.params.project);
    if (!read.ok) return reply.code(read.failure.status).send(error(read.failure.error, read.failure.message));
    return read.value;
  });

  app.get<{ Params: { project: string; version: string } }>(
    `${design}/versions/:version/files`,
    async (request, reply) => {
      if (!projectPathPattern.test(request.params.project))
        return reply.code(400).send(error('invalid_request', 'Need a project id.'));
      const read = await readDesignFiles(deps, request.params.project, request.params.version);
      if (!read.ok) return reply.code(read.failure.status).send(error(read.failure.error, read.failure.message));
      return read.value;
    },
  );
}
