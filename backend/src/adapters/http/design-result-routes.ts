import { PassThrough } from 'node:stream';
import { renderAnalysis } from '../../application/render-analysis.js';
import type { WorkspaceDeps } from '../../application/direction-files.js';
import type { FastifyInstance } from 'fastify';
import { checkDesignAnalysisRequest, checkDesignResultsFindRequest } from '@beetle-design/contracts';
import { findDesignResults, type ResultDeps } from '../../application/design-results.js';
import { placeOf, answer, design, designScope, invalid, projectOf, type DesignSession } from './design-http.js';

/** Thousands of names, or a batch of full results. */
const bodyLimit = 4 * 1024 * 1024;

export function designResultRoutes(
  app: FastifyInstance,
  deps: ResultDeps & WorkspaceDeps,
  session: DesignSession,
): void {
  designScope(app, session, (scope) => {
    scope.post(`${design}/results/find`, { bodyLimit }, async (request, reply) => {
      const body = checkDesignResultsFindRequest(request.body);
      if (!body.ok) return invalid(reply, body.errors);
      return answer(reply, await findDesignResults(deps, projectOf(request), body.value.names));
    });
    scope.post<{ Params: { version: string } }>(
      `${design}/versions/:version/analysis`,
      { bodyLimit },
      async (request, reply) => {
        const body = checkDesignAnalysisRequest(request.body);
        if (!body.ok) return invalid(reply, body.errors);
        const stop = new AbortController();
        reply.raw.once('close', () => stop.abort());
        if (body.value.kind === 'break') {
          const stream = new PassThrough();
          const progress = (line: string) => {
            if (!stream.writableNeedDrain) stream.write(line);
          };
          void renderAnalysis(
            deps,
            { ...placeOf(request), version: request.params.version },
            body.value,
            stop.signal,
            progress,
          ).then(
            (answer) => stream.end(answer.ok ? JSON.stringify(answer.value) + '\n' : ''),
            () => stream.end(),
          );
          return reply.header('X-Accel-Buffering', 'no').type('application/x-ndjson').send(stream);
        }
        try {
          return answer(
            reply,
            await renderAnalysis(
              deps,
              { ...placeOf(request), version: request.params.version },
              body.value,
              stop.signal,
            ),
          );
        } catch {
          return reply.code(503).send({ error: 'analysis_unavailable', message: 'Renderer unavailable.' });
        }
      },
    );
  });
}
